local AutoConfig = { writing = false }

local config_manager = require("server/core/config_manager")
local ban_manager = require("server/core/ban_manager")
local logger = require("server/core/logger")

local CONFIG_FILE = "config.lua"

local function get_settings()
    local settings = SecureServe and SecureServe.AutoConfig
    if type(settings) ~= "table" then return { Enabled = false } end
    return settings
end

local function is_enabled()
    return get_settings().Enabled == true
end

local function trim(value)
    if type(value) ~= "string" then return nil end
    value = value:gsub("^%s+", ""):gsub("%s+$", "")
    value = value:gsub("%.$", "")
    value = value:gsub("^%s+", ""):gsub("%s+$", "")
    if value == "" then return nil end
    return value
end

local function is_safe_name(value)
    value = trim(value)
    if not value or #value > 160 then return false end
    return not value:find("[%z\r\n\"'{}]")
end

local function lua_pattern_escape(value)
    return (value:gsub("([^%w])", "%%%1"))
end

local function lua_quote(value)
    return ("%q"):format(value)
end

local function find_table_close(content, open_pos)
    local depth = 0
    local quote = nil
    local escaped = false

    for i = open_pos, #content do
        local char = content:sub(i, i)

        if quote then
            if escaped then
                escaped = false
            elseif char == "\\" then
                escaped = true
            elseif char == quote then
                quote = nil
            end
        elseif char == "\"" or char == "'" then
            quote = char
        elseif char == "{" then
            depth = depth + 1
        elseif char == "}" then
            depth = depth - 1
            if depth == 0 then return i end
        end
    end

    return nil
end

local function find_named_table(content, name_pattern)
    local start_pos, open_pos = content:find(name_pattern .. "%s*=%s*{")
    if not start_pos then return nil end

    local close_pos = find_table_close(content, open_pos)
    if not close_pos then return nil end

    return start_pos, open_pos, close_pos, content:sub(open_pos + 1, close_pos - 1)
end

local function insert_entry(content, close_pos, line)
    local before = content:sub(1, close_pos - 1)
    local after = content:sub(close_pos)
    local trailing = before:match("([ \t\r\n]*)$") or ""
    local insert_at = close_pos - #trailing
    local prefix = content:sub(1, insert_at - 1)
    local suffix = content:sub(insert_at, close_pos - 1)

    if prefix:sub(-1) ~= "\n" then
        line = "\n" .. line
    end

    return prefix .. line .. suffix .. after
end

local function append_entity_resource(content, resource_name)
    local _, _, close_pos, table_content = find_named_table(content, "SecurityWhitelist")
    if not close_pos then
        return content, false, "table_not_found"
    end

    local escaped = lua_pattern_escape(resource_name)
    if table_content:find("resource%s*=%s*['\"]" .. escaped .. "['\"]") then
        return content, false, "already_exists"
    end

    local entry = ("        { resource = %s, whitelist = true },\n"):format(lua_quote(resource_name))
    return insert_entry(content, close_pos, entry), true
end

local function save_config(content)
    local saved = SaveResourceFile(GetCurrentResourceName(), CONFIG_FILE, content, -1)
    if saved then return true end
    logger.error("Auto-config failed to save " .. CONFIG_FILE)
    return false
end

local function parse_entity_resource(reason)
    reason = trim(reason)
    if not reason then return nil end

    local resource_name = reason:match("Created Suspicious Entity %[.+%] at script:%s*(.+)$")
    if not resource_name then
        resource_name = reason:match("Illegal entity created by resource:%s*(.+)$")
    end
    if not resource_name then
        resource_name = reason:match("Entity spam detected from resource:%s*(.+)$")
    end

    return trim(resource_name)
end

local function patch_config(resource_name)
    while AutoConfig.writing do
        Wait(100)
    end

    AutoConfig.writing = true

    local content = LoadResourceFile(GetCurrentResourceName(), CONFIG_FILE)
    if not content or content == "" then
        AutoConfig.writing = false
        logger.error("Auto-config could not load " .. CONFIG_FILE)
        return false
    end

    local updated, changed, status = append_entity_resource(content, resource_name)

    if not changed then
        AutoConfig.writing = false
        return status == "already_exists"
    end

    local saved = save_config(updated)
    AutoConfig.writing = false

    if saved then
        config_manager.whitelist_entity_resource(resource_name)
        logger.info("Auto-config added entity whitelist entry: " .. resource_name)
        return true
    end

    return false
end

function AutoConfig.initialize()
    logger.info("Auto-config module initialized")
end

function AutoConfig.is_entity_resource_whitelisted(resource_name)
    if resource_name == GetCurrentResourceName() then return true end
    if config_manager.is_entity_resource_whitelisted then
        return config_manager.is_entity_resource_whitelisted(resource_name)
    end
    return false
end

function AutoConfig.process_auto_whitelist(src, reason)
    if not is_enabled() then return false end

    local resource_name = parse_entity_resource(reason)
    if not resource_name or not is_safe_name(resource_name) then return false end
    if AutoConfig.is_entity_resource_whitelisted(resource_name) then return true end

    return patch_config(resource_name)
end

function AutoConfig.ban_with_auto_config(src, reason, details)
    if AutoConfig.process_auto_whitelist(src, reason) then return false end
    return ban_manager.ban_player(src, reason, details)
end

return AutoConfig
