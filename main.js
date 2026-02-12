const { executeGitCommand, executeGithubCommand } = require('./git-commands');
const process = require('process');
const path = require('path');
const fs = require('fs');

const repositories = [
  { path: "../repositories/se-core-merchant", url: "git@github.com:soft-culqi/se-core-merchant.git" },
];

function syncEnvSecrets(repoPath) {
  const stgPath = path.join(repoPath, 'app/config/.env.stg');
  const prdPath = path.join(repoPath, 'app/config/.env.prd');

  if (!fs.existsSync(stgPath) || !fs.existsSync(prdPath)) {
    console.log('Skipping env sync: .env.stg or .env.prd not found');
    return;
  }

  const stgContent = fs.readFileSync(stgPath, 'utf8');
  const prdContent = fs.readFileSync(prdPath, 'utf8');

  const prdMap = new Map();
  prdContent.split(/\r?\n/).forEach((line) => {
    if (!line || line.trim().startsWith('#')) return;
    const match = line.match(/^(\s*[^#=\s]+)(\s*)=(.*)$/);
    if (!match) return;
    const key = match[1].trim();
    const value = match[3].trim();
    prdMap.set(key, value);
  });
  console.log(`Loaded ${prdMap.size} secrets from .env.prd`);
  let changed = false;
  const updatedStg = stgContent.split(/\r?\n/).map((line) => {
    if (!line || line.trim().startsWith('#')) return line;
    const match = line.match(/^(\s*[^#=\s]+)(\s*)=(.*)$/);
    if (!match) return line;
    const rawKey = match[1];
    const key = rawKey.trim();
    const value = match[3].trim();
    if (!value.includes('secrets.')) return line;
    if (!prdMap.has(key)) return line;
    const newValue = prdMap.get(key);
    const nextLine = `${rawKey}${match[2]}=${newValue}`;
    if (nextLine !== line) changed = true;
    return nextLine;
  }).join('\n');
  if (changed) {
    fs.writeFileSync(stgPath, updatedStg, 'utf8');
    console.log('Updated secrets in .env.stg from .env.prd');
  }
  return changed;
}

function upgradePatchVersion(repoPath) {
  const packageJsonPath = path.join(repoPath, 'app/package.json');
  const packageLockPath = path.join(repoPath, 'app/package-lock.json');
  
  if (!fs.existsSync(packageJsonPath)) {
    console.log('Skipping version upgrade: package.json not found');
    return false;
  }

  try {
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
    const versionParts = packageJson.version.split('.');
    versionParts[2] = (parseInt(versionParts[2]) + 1).toString();
    const newVersion = versionParts.join('.');
    packageJson.version = newVersion;
    fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2), 'utf8');
    if (fs.existsSync(packageLockPath)) {
      const packageLock = JSON.parse(fs.readFileSync(packageLockPath, 'utf8'));
      packageLock.version = newVersion;
      fs.writeFileSync(packageLockPath, JSON.stringify(packageLock, null, 2), 'utf8');
    }
    console.log(`Updated package.json version to ${newVersion}`);
    return true;
  } catch (error) {
    console.error('Error upgrading patch version:', error.message);
    return false;
  }
}

function main() {
  const baseDir = process.cwd();
  
  repositories.forEach((repo) => {
    const repoPath = path.join(baseDir, repo.path);
    
    // Check if repository path exists
    if (!fs.existsSync(repoPath)) {
      console.log(`\n=== Cloning ${repo.path} ===`);
      try {
        executeGitCommand(`clone ${repo.url} ${repoPath}`);
      } catch (error) {
        console.error(`Error cloning ${repo.path}:`, error.message);
        return;
      }
    }
    
    try {
      process.chdir(repoPath);
      console.log(`\n=== Repository: ${repo.path} ===`);
      executeGitCommand('reset --hard HEAD');
      executeGitCommand('checkout develop');
      executeGitCommand('fetch origin');
      executeGitCommand('branch -D feature/C2ADGCS-10322-migracion-a-multiregion');
      executeGitCommand('checkout -b feature/C2ADGCS-10322-migracion-a-multiregion');
      executeGitCommand('reset --hard origin/develop');
      executeGitCommand('rebase -Xtheirs origin/staging');
      executeGitCommand('merge origin/develop');
      const envChanged = syncEnvSecrets(repoPath);
      const versionChanged = upgradePatchVersion(repoPath); 
      if (envChanged || versionChanged) {
        executeGitCommand('add .');
        executeGitCommand('commit -m "feat: se remueve inyecciones de secretos en staging"');
      }
      executeGitCommand('push origin -f feature/C2ADGCS-10322-migracion-a-multiregion');
      // executeGithubCommand('pr create --base develop --head feature/C2ADGCS-10322-migracion-a-multiregion --title "feat: se remueve inyecciones de secretos en staging"');
    } catch (error) {
      console.error(`Error accessing ${repo.path}:`, error.message);
    } finally {
      process.chdir(baseDir);
    }
  });
}

main();