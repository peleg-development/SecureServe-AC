local ProtectionManager = require("client/protections/protection_manager")
local ProtectionHelper  = require("client/core/protection_helper")
local Cache = require("client/core/cache")

---@class AntiLoadResourceFileModule
local AntiLoadResourceFile = {}
local loadedModules = {}
local pendingResourceChecks = {}
local playerLoaded = false

---@description Initialize Anti Load Resource File protection
function AntiLoadResourceFile.initialize()    
    Citizen.CreateThread(function()
        Citizen.Wait(10000)
        playerLoaded = true
    end)

    AddEventHandler("onResourceStop", function(resourceName)
        loadedModules[resourceName] = nil
    end)

    RegisterNetEvent("SecureServe:Client_Callbacks:Protections:GetResourceStatus", function(stopped, started, restarted)
        if not playerLoaded or stopped or started or restarted then
            for resourceName, _ in pairs(pendingResourceChecks) do
                loadedModules[resourceName] = true
            end
            pendingResourceChecks = {}
            return
        end
        
        Citizen.SetTimeout(5000, function()
            if playerLoaded then
                for resourceName, _ in pairs(pendingResourceChecks) do
                    if loadedModules[resourceName] then
                        ProtectionHelper.punish('Anti Load Resource File',
                            "Resource " .. resourceName .. " loaded the SecureServe module multiple times without restart")
                    end
                    loadedModules[resourceName] = true
                end
            else
                for resourceName, _ in pairs(pendingResourceChecks) do
                    loadedModules[resourceName] = true
                end
            end
            pendingResourceChecks = {}
        end)
    end)

    AddEventHandler("SecureServe:Client:ModuleLoaded", function(resourceName)
        pendingResourceChecks[resourceName] = true
        TriggerServerEvent("SecureServe:Server_Callbacks:Protections:GetResourceStatus")
    end)
end

ProtectionManager.register_protection("load_resource_file", AntiLoadResourceFile.initialize)

return AntiLoadResourceFile 