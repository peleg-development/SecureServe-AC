/**
 * SecureServe installation module
 * Handles resource discovery and manifest modification
 * @module install
 * @author SecureServe Development Team
 */

const fs = require('fs');
const path = require('path');

// Configuration constants
const CURRENT_RESOURCE_NAME = GetCurrentResourceName();
const RESOURCES_PATH = GetResourcePath(CURRENT_RESOURCE_NAME);
const PARENT_PATH = path.dirname(RESOURCES_PATH);

/**
 * Logger utility to standardize console output
 * @namespace Logger
 */
const Logger = {
    /**
     * Log an info message
     * @param {string} message - The message to log
     */
    info: (message) => console.log(`[INFO] ${message}`),
    
    /**
     * Log a success message
     * @param {string} message - The message to log
     */
    success: (message) => console.log(`[SUCCESS] ${message}`),
    
    /**
     * Log a warning message
     * @param {string} message - The message to log
     */
    warning: (message) => console.log(`[WARNING] ${message}`),
    
    /**
     * Log an error message
     * @param {string} message - The message to log
     */
    error: (message) => console.error(`[ERROR] ${message}`),
    
    /**
     * Log a debug message
     * @param {string} message - The message to log
     */
    debug: (message) => console.log(`[DEBUG] ${message}`)
};

/**
 * Get the full path to a resource
 * @param {string} resourceName - Name of the resource to get path for
 * @return {string} Full path to the resource
 */
function getResourcePath(resourceName) {
    return GetResourcePath(resourceName);
}

/**
 * Find all resources on the server
 * @return {Array<Object>} Array of resource objects with name, path, and manifest properties
 */
function findAllResources() {
    const resourceDirs = [];
    
    let currentPath = PARENT_PATH;
    let resourcesPath = null;
    let attempts = 0;
    
    while (!resourcesPath && attempts < 5) {
        attempts++;
        
        if (path.basename(currentPath).toLowerCase() === 'resources') {
            resourcesPath = currentPath;
            break;
        }
        
        const possibleResourcesPath = path.join(currentPath, 'resources');
        if (fs.existsSync(possibleResourcesPath)) {
            resourcesPath = possibleResourcesPath;
            break;
        }
        
        const parentPath = path.dirname(currentPath);
        if (parentPath === currentPath) {
            break;
        }
        currentPath = parentPath;
    }
    
    if (resourcesPath) {
        scanDirectory(resourcesPath, resourceDirs);
    } else {
        Logger.warning("Could not find main resources directory, using parent directory only");
        scanDirectory(PARENT_PATH, resourceDirs);
    }
    
    return resourceDirs;
}

/**
 * Recursively scan directories to find resource directories
 * @param {string} dirPath - Directory to scan
 * @param {Array} resourceDirs - Array to collect results
 * @param {number} [depth=0] - Current recursion depth
 */
function scanDirectory(dirPath, resourceDirs, depth = 0) {
    if (depth > 3) return;
    
    try {
        const items = fs.readdirSync(dirPath);
        
        for (const item of items) {
            if (item.startsWith('.') || item === 'node_modules' || item === 'cache') continue;
            
            const fullPath = path.join(dirPath, item);
            
            if (fs.statSync(fullPath).isDirectory()) {
                const manifestPath = path.join(fullPath, 'fxmanifest.lua');
                const legacyManifestPath = path.join(fullPath, '__resource.lua');
                
                if (fs.existsSync(manifestPath) || fs.existsSync(legacyManifestPath)) {
                    resourceDirs.push({
                        name: item,
                        path: fullPath,
                        manifest: fs.existsSync(manifestPath) ? 'fxmanifest.lua' : '__resource.lua'
                    });
                } else {
                    scanDirectory(fullPath, resourceDirs, depth + 1);
                }
            }
        }
    } catch (error) {
        Logger.error(`Scanning directory ${dirPath}: ${error.message}`);
    }
}

/**
 * Read a manifest file
 * @param {string} filePath - Path to manifest file
 * @return {string|null} Content of the manifest file or null if read failed
 */
function readManifestFile(filePath) {
    try {
        return fs.readFileSync(filePath, 'utf8');
    } catch (error) {
        Logger.error(`Reading manifest file ${filePath}: ${error.message}`);
        return null;
    }
}

/**
 * Write to a manifest file
 * @param {string} filePath - Path to manifest file
 * @param {string} content - New content to write
 * @return {boolean} Success status
 */
function writeManifestFile(filePath, content) {
    try {
        fs.writeFileSync(filePath, content, 'utf8');
        return true;
    } catch (error) {
        Logger.error(`Writing manifest file ${filePath}: ${error.message}`);
        return false;
    }
}

/**
 * Check if manifest has old SecureServe include
 * @param {string} manifestContent - Content of manifest file
 * @return {boolean} Whether it has the old SecureServe include
 */
function hasOldSecureServe(manifestContent) {
    return manifestContent.includes(`shared_script "@${CURRENT_RESOURCE_NAME}/module.lua"`);
}

/**
 * Check if manifest has new SecureServe includes
 * @param {string} manifestContent - Content of manifest file
 * @return {boolean} Whether it has the new SecureServe includes
 */
function hasNewSecureServe(manifestContent) {
    return manifestContent.includes(`shared_script "@${CURRENT_RESOURCE_NAME}/src/module/module.lua"`);
}

function removeLegacyKeyFile(manifestContent) {
    const resourceName = CURRENT_RESOURCE_NAME.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Match the standalone file directive written by previous SecureServe installers.
    const entry = new RegExp(`^[ \\t]*file[ \\t]+(["'])@${resourceName}/secureserve\\.key\\1[ \\t]*(?:\\r?\\n|$)`, 'gm');
    return manifestContent.replace(entry, '');
}

/**
 * Add SecureServe includes to manifest content
 * @param {string} manifestContent - Content of manifest file
 * @return {string} Updated manifest content
 */
function addSecureServe(manifestContent) {
    if (manifestContent.includes(`name "${CURRENT_RESOURCE_NAME}"`) || 
        manifestContent.includes(`name '${CURRENT_RESOURCE_NAME}'`)) {
        return manifestContent;
    }
    
    manifestContent = removeLegacyKeyFile(manifestContent);
    manifestContent = manifestContent.replace(`shared_script "@${CURRENT_RESOURCE_NAME}/module.lua"`, '');

    if (hasNewSecureServe(manifestContent)) {
        return manifestContent;
    }

    let insertPosition = 0;
    
    if (manifestContent.includes('fx_version')) {
        const fxVersionPos = manifestContent.indexOf('fx_version');
        const lineEnd = manifestContent.indexOf('\n', fxVersionPos);
        insertPosition = lineEnd + 1;
    } else {
        const positions = [
            manifestContent.indexOf('client_script'),
            manifestContent.indexOf('server_script'),
            manifestContent.indexOf('shared_script')
        ].filter(pos => pos !== -1);
        
        if (positions.length > 0) {
            insertPosition = Math.min(...positions);
        }
    }
    
    const insertion = `\nshared_script "@${CURRENT_RESOURCE_NAME}/src/module/module.lua"\n\n`;
    return manifestContent.slice(0, insertPosition) + insertion + manifestContent.slice(insertPosition);
}

/**
 * Remove SecureServe references from manifest content
 * @param {string} manifestContent - Content of manifest file
 * @return {string} Updated manifest content with SecureServe removed
 */
function removeSecureServe(manifestContent) {
    manifestContent = manifestContent.replace(`shared_script "@${CURRENT_RESOURCE_NAME}/module.lua"`, '');
    manifestContent = manifestContent.replace(`shared_script "@${CURRENT_RESOURCE_NAME}/src/module/module.lua"`, '');
    // Clean up excess newlines
    manifestContent = manifestContent.replace(/\n\s*\n\s*\n/g, '\n\n');
    
    return manifestContent;
}

/**
 * Find resource directories in the specified path
 * @param {string} dirPath - Directory to scan
 * @return {Array<Object>} Array of resource objects with name, path, and manifest properties
 */
function findResourceDirectories(dirPath) {
    try {
        const items = fs.readdirSync(dirPath);
        const resourceDirs = [];

        for (const item of items) {
            const fullPath = path.join(dirPath, item);
            
            if (fs.statSync(fullPath).isDirectory()) {
                const manifestPath = path.join(fullPath, 'fxmanifest.lua');
                const legacyManifestPath = path.join(fullPath, '__resource.lua');
                
                if (fs.existsSync(manifestPath) || fs.existsSync(legacyManifestPath)) {
                    resourceDirs.push({
                        name: item,
                        path: fullPath,
                        manifest: fs.existsSync(manifestPath) ? 'fxmanifest.lua' : '__resource.lua'
                    });
                }
            }
        }
        
        return resourceDirs;
    } catch (error) {
        Logger.error(`Scanning directory ${dirPath}: ${error.message}`);
        return [];
    }
}

/**
 * Recursively search for server.cfg
 * @param {string} startDir - Directory to start searching from
 * @param {number} maxDepth - Maximum depth to search
 * @param {number} [currentDepth=0] - Current recursion depth
 * @returns {string|null} Path to server.cfg or null if not found
 */
function findServerCfg(startDir, maxDepth, currentDepth = 0) {
    if (currentDepth > maxDepth) return null;
    
    try {
        const serverCfgPath = path.join(startDir, 'server.cfg');
        if (fs.existsSync(serverCfgPath)) {
            return serverCfgPath;
        }
        
        const items = fs.readdirSync(startDir);
        for (const item of items) {
            if (item.startsWith('.') || item === 'node_modules' || item === 'cache') continue;
            
            const fullPath = path.join(startDir, item);
            if (fs.statSync(fullPath).isDirectory()) {
                const result = findServerCfg(fullPath, maxDepth, currentDepth + 1);
                if (result) return result;
            }
        }
        
        if (currentDepth < maxDepth) {
            const parentPath = path.dirname(startDir);
            if (parentPath !== startDir) { 
                return findServerCfg(parentPath, maxDepth, currentDepth + 1);
            }
        }
        
        return null;
    } catch (error) {
        Logger.error(`Searching for server.cfg in ${startDir}: ${error.message}`);
        return null;
    }
}

/**
 * Ensures SecureServe starts before other resources in server.cfg
 * @return {boolean} Success status
 */
function ensureSecureServeStartsFirst() {
    const possibleLocations = [
        path.join(PARENT_PATH, 'server.cfg'),
        path.join(PARENT_PATH, 'server', 'server.cfg'),
        path.join(PARENT_PATH, 'config', 'server.cfg'),
        path.join(PARENT_PATH, '..', 'server.cfg'),
        path.join(PARENT_PATH, '..', 'server', 'server.cfg'),
        path.join(PARENT_PATH, '..', 'config', 'server.cfg'),
        path.join(PARENT_PATH, '..', '..', 'server.cfg'),
        path.join(PARENT_PATH, '..', '..', 'server', 'server.cfg'),
        path.join(PARENT_PATH, '..', '..', 'config', 'server.cfg')
    ];
    
    let serverCfgPath = null;
    
    for (const loc of possibleLocations) {
        if (fs.existsSync(loc)) {
            serverCfgPath = loc;
            Logger.debug(`Found server.cfg at: ${serverCfgPath}`);
            break;
        }
    }
    
    if (!serverCfgPath) {
        serverCfgPath = findServerCfg(PARENT_PATH, 4); 
        
        if (serverCfgPath) {
            Logger.debug(`Found server.cfg by searching: ${serverCfgPath}`);
        }
    }
    
    if (!serverCfgPath) {
        Logger.error('Could not find server.cfg. Please manually ensure SecureServe starts first.');
        return false;
    }
    
    try {
        let content = fs.readFileSync(serverCfgPath, 'utf8');
        
        content = content.replace(new RegExp(`\\s*ensure\\s+${CURRENT_RESOURCE_NAME}\\s*`, 'g'), '\n');
        
        const firstEnsurePos = content.indexOf('ensure ');
        if (firstEnsurePos === -1) {
            content += `\n\nensure ${CURRENT_RESOURCE_NAME}\n`;
        } else {
            content = content.slice(0, firstEnsurePos) + 
                     `\nensure ${CURRENT_RESOURCE_NAME}\n\n` + 
                     content.slice(firstEnsurePos);
        }
        
        fs.writeFileSync(serverCfgPath, content, 'utf8');
        Logger.success(`Updated ${serverCfgPath} to ensure ${CURRENT_RESOURCE_NAME} starts first.`);
        return true;
    } catch (error) {
        Logger.error(`Updating server.cfg: ${error.message}`);
        return false;
    }
}

/**
 * Install SecureServe protection on all resources
 * @return {void}
 */
function installSecureServe() {
    Logger.info(`Starting ${CURRENT_RESOURCE_NAME} installation...`);
    
    const resources = findAllResources();
    Logger.info(`Found ${resources.length} resources to process.`);
    
    let successCount = 0;
    let failCount = 0;
    
    for (const resource of resources) {
        if (resource.name === CURRENT_RESOURCE_NAME) continue;
        
        const manifestPath = path.join(resource.path, resource.manifest);
        const content = readManifestFile(manifestPath);
        
        if (!content) {
            failCount++;
            continue;
        }
        
        const updatedContent = addSecureServe(content);
        if (updatedContent === content) {
            successCount++;
            continue;
        }

        if (writeManifestFile(manifestPath, updatedContent)) {
            Logger.success(`Added ${CURRENT_RESOURCE_NAME} to ${resource.name}`);
            successCount++;
        } else {
            Logger.error(`Failed to add ${CURRENT_RESOURCE_NAME} to ${resource.name}`);
            failCount++;
        }
    }
    
    ensureSecureServeStartsFirst();
    
    Logger.info(`${CURRENT_RESOURCE_NAME} installation complete. Success: ${successCount}, Failed: ${failCount}`);
}

/**
 * Uninstall SecureServe protection from all resources
 * @return {void}
 */
function uninstallSecureServe() {
    Logger.info(`Starting ${CURRENT_RESOURCE_NAME} uninstallation...`);
    
    const resources = findAllResources();
    Logger.info(`Found ${resources.length} resources to process.`);
    
    let successCount = 0;
    let failCount = 0;
    
    for (const resource of resources) {
        if (resource.name === CURRENT_RESOURCE_NAME) continue;
        
        const manifestPath = path.join(resource.path, resource.manifest);
        const content = readManifestFile(manifestPath);
        
        if (!content) {
            failCount++;
            continue;
        }
        
        const withoutKey = removeLegacyKeyFile(content);
        if (!hasOldSecureServe(content) && !hasNewSecureServe(content) && withoutKey === content) {
            successCount++;
            continue;
        }

        const updatedContent = removeSecureServe(withoutKey);

        if (writeManifestFile(manifestPath, updatedContent)) {
            // Logger.success(`Removed ${CURRENT_RESOURCE_NAME} from ${resource.name}`);
            successCount++;
        } else {
            Logger.error(`Failed to remove ${CURRENT_RESOURCE_NAME} from ${resource.name}`);
            failCount++;
        }
    }
    
    Logger.info(`${CURRENT_RESOURCE_NAME} uninstallation complete. Success: ${successCount}, Failed: ${failCount}`);
}

/**
 * Update SecureServe protection on all resources
 * @return {void}
 */
function updateSecureServe() {
    Logger.info(`Starting ${CURRENT_RESOURCE_NAME} update...`);
    
    const resources = findAllResources();
    Logger.info(`Found ${resources.length} resources to process.`);
    
    let updatedCount = 0;
    let alreadyUpdatedCount = 0;
    let failCount = 0;
    
    for (const resource of resources) {
        if (resource.name === CURRENT_RESOURCE_NAME) continue;
        
        const manifestPath = path.join(resource.path, resource.manifest);
        const content = readManifestFile(manifestPath);
        
        if (!content) {
            failCount++;
            continue;
        }
        
        const updatedContent = addSecureServe(content);
        if (updatedContent === content) {
            alreadyUpdatedCount++;
            continue;
        }

        if (writeManifestFile(manifestPath, updatedContent)) {
            Logger.success(`Updated ${CURRENT_RESOURCE_NAME} in ${resource.name}`);
            updatedCount++;
        } else {
            Logger.error(`Failed to update ${CURRENT_RESOURCE_NAME} in ${resource.name}`);
            failCount++;
        }
    }
    
    ensureSecureServeStartsFirst();
    
    Logger.info(`${CURRENT_RESOURCE_NAME} update complete. Updated: ${updatedCount}, Already updated: ${alreadyUpdatedCount}, Failed: ${failCount}`);
}

RegisterCommand('secureinstall', (source, args, raw) => {
    if (source !== 0) {
        Logger.warning('This command can only be run from the server console');
        return;
    }
    
    installSecureServe();
}, true);

RegisterCommand('secureuninstall', (source, args, raw) => {
    if (source !== 0) {
        Logger.warning('This command can only be run from the server console');
        return;
    }
    
    uninstallSecureServe();
}, true);

RegisterCommand('secureupdate', (source, args, raw) => {
    if (source !== 0) {
        Logger.warning('This command can only be run from the server console');
        return;
    }
    
    updateSecureServe();
}, true);

Logger.info(`${CURRENT_RESOURCE_NAME} install script loaded.`);

/**
 * Run installation after server has fully started
 */
on('onServerResourceStart', (resourceName) => {
    if (resourceName === CURRENT_RESOURCE_NAME) {
        setTimeout(() => {
            Logger.info(`${CURRENT_RESOURCE_NAME} install script starting...`);

            try {
                const configPath = path.join(RESOURCES_PATH, 'config.lua');
                let moduleEnabled = true;
                try {
                    const cfg = fs.readFileSync(configPath, 'utf8');
                    const match = cfg.match(/SecureServe\s*\.\s*Module\s*=\s*\{[\s\S]*?ModuleEnabled\s*=\s*(true|false)/i);
                    if (match && match[1]) {
                        moduleEnabled = match[1].toLowerCase() === 'true';
                        Logger.info(`ModuleEnabled detected as: ${match[1]}`);
                    } else {
                        Logger.warning(`Could not find ModuleEnabled setting, defaulting to: ${moduleEnabled}`);
                    }
                } catch (e) {
                    Logger.error(`Error reading config: ${e.message}`);
                    moduleEnabled = true;
                }

                Logger.info(`ModuleEnabled setting: ${moduleEnabled}`);
                if (moduleEnabled) {
                    Logger.info(`Installing SecureServe protections...`);
                    installSecureServe();
                } else {
                    Logger.info(`Uninstalling SecureServe protections...`);
                    uninstallSecureServe();
                }
            } catch (e) {
                Logger.error(`Installer runtime error: ${e.message}`);
            }
        }, 5000);
    }
});
