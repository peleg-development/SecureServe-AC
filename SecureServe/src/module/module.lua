local RESOURCE_NAME = GetCurrentResourceName()
local ENTITY_WAIT_TIMEOUT = 5000

local function waitForEntity(entity)
    local function now()
        if GetGameTimer then return GetGameTimer() end
        return math.floor(os.clock() * 1000)
    end

    local startedAt = now()

    while entity and entity ~= 0 and not DoesEntityExist(entity) do
        Wait(1)
        if (now() - startedAt) > ENTITY_WAIT_TIMEOUT then
            return false
        end
    end

    return entity and entity ~= 0 and DoesEntityExist(entity)
end

local function reportCreatedEntity(entity)
    if not waitForEntity(entity) then return end

    local model = GetEntityModel(entity)
    if not IsDuplicityVersion() then
        TriggerServerEvent("SecureServe:Server:Methods:Entity:Create", entity, RESOURCE_NAME, model)
    else
        TriggerEvent("SecureServe:Server:Methods:Entity:CreateServer", entity, RESOURCE_NAME, model)
    end
end

local function createEntity(originalFunction, ...)
    local entity = originalFunction(...)

    if IsDuplicityVersion() then
        Citizen.CreateThread(function()
            reportCreatedEntity(entity)
        end)
    else
        reportCreatedEntity(entity)
    end

    return entity
end

local function wrapEntityNative(name)
    local originalFunction = _G[name]
    if type(originalFunction) ~= "function" then return end

    _G[name] = function(...)
        return createEntity(originalFunction, ...)
    end
end

local function isValidResource(resourceName)
    if type(resourceName) ~= "string" or resourceName == "" then return false end

    local invalidResources = {
        fivem = true,
        gta = true,
        citizen = true,
        system = true,
    }

    return invalidResources[resourceName:lower()] ~= true
end

local function getWeaponHash(args, weaponArgIndex)
    if not weaponArgIndex or not args[weaponArgIndex] then return nil end

    local weaponArg = args[weaponArgIndex]
    if type(weaponArg) == "string" then
        return GetHashKey(weaponArg)
    end

    return weaponArg
end

local function wrapWeaponNative(native)
    local originalFunction = _G[native.name]
    if type(originalFunction) ~= "function" then return end

    _G[native.name] = function(...)
        local args = { ... }
        local resourceName = GetCurrentResourceName()

        if isValidResource(resourceName) then
            TriggerEvent("SecureServe:Weapons:Whitelist", {
                weapon = getWeaponHash(args, native.argIndex),
                source = GetPlayerServerId(PlayerId()),
                resource = resourceName,
            })
        end

        return originalFunction(table.unpack(args))
    end
end

for _, nativeName in ipairs({
    "CreateObject",
    "CreateObjectNoOffset",
    "CreateVehicle",
    "CreatePed",
    "CreatePedInsideVehicle",
    "CreateRandomPed",
    "CreateRandomPedAsDriver",
    "CreateScriptVehicleGenerator",
    "CreateVehicleServerSetter",
    "CreateAutomobile",
}) do
    wrapEntityNative(nativeName)
end

if not IsDuplicityVersion() then
    TriggerEvent("SecureServe:Client:ModuleLoaded", RESOURCE_NAME)

    for _, native in ipairs({
        { name = "GiveWeaponToPed",     argIndex = 2 },
        { name = "RemoveWeaponFromPed", argIndex = 2 },
        { name = "RemoveAllPedWeapons", argIndex = nil },
        { name = "SetCurrentPedWeapon", argIndex = 2 },
    }) do
        wrapWeaponNative(native)
    end
end
