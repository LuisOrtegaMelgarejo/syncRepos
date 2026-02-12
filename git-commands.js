const { execSync } = require('child_process');

/**
 * Execute a git command synchronously
 * @param {string} command - The git command to execute (without 'git' prefix)
 * @returns {string} - The command output
 */
function executeGitCommand(command) {
  try {
    const result = execSync(`git ${command}`, { encoding: 'utf-8' });
    console.log(result);
    return result;
  } catch (error) {
    console.error(`Error executing git ${command}:`, error.message);
    return null;
  }
}

function executeGithubCommand(command) {
  try {
    const result = execSync(`gh ${command}`, { encoding: 'utf-8' });
    console.log(result);
    return result;
  } catch (error) {
    console.error(`Error executing gh ${command}:`, error.message);
    return null;
  }
}

module.exports = { executeGitCommand, executeGithubCommand };
