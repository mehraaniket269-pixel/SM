import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { logger } from '../src/utils/logger';

interface SecurityIssue {
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  category: string;
  description: string;
  file?: string;
  line?: number;
  recommendation: string;
}

interface AuditReport {
  timestamp: Date;
  overallScore: number;
  issues: SecurityIssue[];
  summary: {
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
}

class SecurityAuditor {
  private issues: SecurityIssue[] = [];

  async runFullAudit(): Promise<AuditReport> {
    logger.info('Starting comprehensive security audit...');

    this.issues = [];

    // Run different audit checks
    await this.auditDependencies();
    await this.auditSmartContracts();
    await this.auditSourceCode();
    await this.auditConfiguration();
    await this.auditDockerfiles();
    await this.auditEnvironmentVariables();

    const summary = this.calculateSummary();
    const overallScore = this.calculateOverallScore(summary);

    const report: AuditReport = {
      timestamp: new Date(),
      overallScore,
      issues: this.issues,
      summary
    };

    await this.generateReport(report);
    return report;
  }

  private async auditDependencies(): Promise<void> {
    logger.info('Auditing dependencies...');

    try {
      // Run npm audit
      const auditResult = execSync('npm audit --json', { encoding: 'utf8' });
      const audit = JSON.parse(auditResult);

      if (audit.vulnerabilities) {
        Object.entries(audit.vulnerabilities).forEach(([pkg, vuln]: [string, any]) => {
          this.issues.push({
            severity: this.mapSeverity(vuln.severity),
            category: 'Dependencies',
            description: `Vulnerable dependency: ${pkg} - ${vuln.title}`,
            recommendation: `Update ${pkg} to version ${vuln.fixAvailable?.version || 'latest'}`
          });
        });
      }
    } catch (error) {
      logger.warn('npm audit failed, continuing with other checks');
    }

    // Check for known vulnerable packages
    const vulnerablePackages = [
      'lodash@<4.17.21',
      'axios@<0.21.2',
      'express@<4.17.3'
    ];

    const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
    const allDeps = { ...packageJson.dependencies, ...packageJson.devDependencies };

    vulnerablePackages.forEach(vulnPkg => {
      const [name, version] = vulnPkg.split('@');
      if (allDeps[name]) {
        this.issues.push({
          severity: 'HIGH',
          category: 'Dependencies',
          description: `Potentially vulnerable package: ${name}`,
          recommendation: `Review and update ${name} to a secure version`
        });
      }
    });
  }

  private async auditSmartContracts(): Promise<void> {
    logger.info('Auditing smart contracts...');

    const contractsDir = 'contracts';
    if (!fs.existsSync(contractsDir)) return;

    const contractFiles = fs.readdirSync(contractsDir)
      .filter(file => file.endsWith('.sol'));

    for (const file of contractFiles) {
      const filePath = path.join(contractsDir, file);
      const content = fs.readFileSync(filePath, 'utf8');

      // Check for common smart contract vulnerabilities
      this.checkReentrancy(content, file);
      this.checkIntegerOverflow(content, file);
      this.checkAccessControl(content, file);
      this.checkRandomness(content, file);
      this.checkGasLimits(content, file);
    }
  }

  private checkReentrancy(content: string, file: string): void {
    const lines = content.split('\n');
    
    lines.forEach((line, index) => {
      // Check for external calls before state changes
      if (line.includes('.call(') || line.includes('.send(') || line.includes('.transfer(')) {
        const nextLines = lines.slice(index + 1, index + 5);
        const hasStateChange = nextLines.some(nextLine => 
          nextLine.includes('=') && !nextLine.includes('==')
        );

        if (hasStateChange) {
          this.issues.push({
            severity: 'HIGH',
            category: 'Smart Contracts',
            description: 'Potential reentrancy vulnerability',
            file,
            line: index + 1,
            recommendation: 'Use checks-effects-interactions pattern or reentrancy guard'
          });
        }
      }
    });
  }

  private checkIntegerOverflow(content: string, file: string): void {
    const lines = content.split('\n');
    
    lines.forEach((line, index) => {
      if ((line.includes('+') || line.includes('-') || line.includes('*')) && 
          !line.includes('SafeMath') && 
          !line.includes('unchecked')) {
        this.issues.push({
          severity: 'MEDIUM',
          category: 'Smart Contracts',
          description: 'Potential integer overflow/underflow',
          file,
          line: index + 1,
          recommendation: 'Use SafeMath library or Solidity 0.8+ built-in overflow checks'
        });
      }
    });
  }

  private checkAccessControl(content: string, file: string): void {
    const lines = content.split('\n');
    
    lines.forEach((line, index) => {
      if (line.includes('function') && line.includes('public') && 
          !line.includes('onlyOwner') && !line.includes('onlyAdmin') &&
          (line.includes('withdraw') || line.includes('transfer') || line.includes('mint'))) {
        this.issues.push({
          severity: 'HIGH',
          category: 'Smart Contracts',
          description: 'Public function without access control',
          file,
          line: index + 1,
          recommendation: 'Add appropriate access control modifiers'
        });
      }
    });
  }

  private checkRandomness(content: string, file: string): void {
    const lines = content.split('\n');
    
    lines.forEach((line, index) => {
      if (line.includes('block.timestamp') || line.includes('block.difficulty') || 
          line.includes('blockhash')) {
        this.issues.push({
          severity: 'MEDIUM',
          category: 'Smart Contracts',
          description: 'Weak source of randomness',
          file,
          line: index + 1,
          recommendation: 'Use Chainlink VRF or similar secure randomness source'
        });
      }
    });
  }

  private checkGasLimits(content: string, file: string): void {
    const lines = content.split('\n');
    
    lines.forEach((line, index) => {
      if (line.includes('for(') || line.includes('while(')) {
        this.issues.push({
          severity: 'LOW',
          category: 'Smart Contracts',
          description: 'Potential gas limit issue with loops',
          file,
          line: index + 1,
          recommendation: 'Consider gas optimization and loop limits'
        });
      }
    });
  }

  private async auditSourceCode(): Promise<void> {
    logger.info('Auditing source code...');

    const srcDir = 'src';
    if (!fs.existsSync(srcDir)) return;

    this.auditDirectory(srcDir);
  }

  private auditDirectory(dir: string): void {
    const files = fs.readdirSync(dir);

    files.forEach(file => {
      const filePath = path.join(dir, file);
      const stat = fs.statSync(filePath);

      if (stat.isDirectory()) {
        this.auditDirectory(filePath);
      } else if (file.endsWith('.ts') || file.endsWith('.js')) {
        this.auditSourceFile(filePath);
      }
    });
  }

  private auditSourceFile(filePath: string): void {
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split('\n');

    lines.forEach((line, index) => {
      // Check for hardcoded secrets
      if (this.containsHardcodedSecret(line)) {
        this.issues.push({
          severity: 'CRITICAL',
          category: 'Source Code',
          description: 'Hardcoded secret or credential',
          file: filePath,
          line: index + 1,
          recommendation: 'Move secrets to environment variables'
        });
      }

      // Check for SQL injection vulnerabilities
      if (this.hasSQLInjectionRisk(line)) {
        this.issues.push({
          severity: 'HIGH',
          category: 'Source Code',
          description: 'Potential SQL injection vulnerability',
          file: filePath,
          line: index + 1,
          recommendation: 'Use parameterized queries or ORM'
        });
      }

      // Check for XSS vulnerabilities
      if (this.hasXSSRisk(line)) {
        this.issues.push({
          severity: 'MEDIUM',
          category: 'Source Code',
          description: 'Potential XSS vulnerability',
          file: filePath,
          line: index + 1,
          recommendation: 'Sanitize user input and use proper encoding'
        });
      }

      // Check for insecure random number generation
      if (line.includes('Math.random()')) {
        this.issues.push({
          severity: 'LOW',
          category: 'Source Code',
          description: 'Insecure random number generation',
          file: filePath,
          line: index + 1,
          recommendation: 'Use crypto.randomBytes() for security-sensitive operations'
        });
      }
    });
  }

  private containsHardcodedSecret(line: string): boolean {
    const secretPatterns = [
      /password\s*[:=]\s*["'][^"']+["']/i,
      /api[_-]?key\s*[:=]\s*["'][^"']+["']/i,
      /secret\s*[:=]\s*["'][^"']+["']/i,
      /token\s*[:=]\s*["'][^"']+["']/i,
      /private[_-]?key\s*[:=]\s*["'][^"']+["']/i
    ];

    return secretPatterns.some(pattern => pattern.test(line));
  }

  private hasSQLInjectionRisk(line: string): boolean {
    return line.includes('query(') && line.includes('+') && 
           (line.includes('req.') || line.includes('params.') || line.includes('body.'));
  }

  private hasXSSRisk(line: string): boolean {
    return (line.includes('innerHTML') || line.includes('document.write')) &&
           (line.includes('req.') || line.includes('params.') || line.includes('body.'));
  }

  private async auditConfiguration(): Promise<void> {
    logger.info('Auditing configuration files...');

    // Check package.json
    const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
    
    if (!packageJson.scripts?.test) {
      this.issues.push({
        severity: 'LOW',
        category: 'Configuration',
        description: 'No test script defined',
        file: 'package.json',
        recommendation: 'Add comprehensive test suite'
      });
    }

    // Check TypeScript configuration
    if (fs.existsSync('tsconfig.json')) {
      const tsConfig = JSON.parse(fs.readFileSync('tsconfig.json', 'utf8'));
      
      if (!tsConfig.compilerOptions?.strict) {
        this.issues.push({
          severity: 'MEDIUM',
          category: 'Configuration',
          description: 'TypeScript strict mode not enabled',
          file: 'tsconfig.json',
          recommendation: 'Enable strict mode for better type safety'
        });
      }
    }

    // Check for .env files in repository
    if (fs.existsSync('.env')) {
      this.issues.push({
        severity: 'HIGH',
        category: 'Configuration',
        description: '.env file committed to repository',
        file: '.env',
        recommendation: 'Remove .env from repository and add to .gitignore'
      });
    }
  }

  private async auditDockerfiles(): Promise<void> {
    logger.info('Auditing Dockerfiles...');

    const dockerfiles = ['Dockerfile', 'Dockerfile.api', 'ai-services/Dockerfile', 'frontend/Dockerfile'];

    dockerfiles.forEach(dockerfile => {
      if (fs.existsSync(dockerfile)) {
        const content = fs.readFileSync(dockerfile, 'utf8');
        const lines = content.split('\n');

        lines.forEach((line, index) => {
          // Check for running as root
          if (line.includes('USER root')) {
            this.issues.push({
              severity: 'HIGH',
              category: 'Docker',
              description: 'Container running as root user',
              file: dockerfile,
              line: index + 1,
              recommendation: 'Create and use non-root user'
            });
          }

          // Check for latest tag usage
          if (line.includes('FROM') && line.includes(':latest')) {
            this.issues.push({
              severity: 'MEDIUM',
              category: 'Docker',
              description: 'Using latest tag in base image',
              file: dockerfile,
              line: index + 1,
              recommendation: 'Use specific version tags for reproducible builds'
            });
          }

          // Check for ADD instead of COPY
          if (line.startsWith('ADD ') && !line.includes('http')) {
            this.issues.push({
              severity: 'LOW',
              category: 'Docker',
              description: 'Using ADD instead of COPY',
              file: dockerfile,
              line: index + 1,
              recommendation: 'Use COPY for local files, ADD only for URLs'
            });
          }
        });
      }
    });
  }

  private async auditEnvironmentVariables(): Promise<void> {
    logger.info('Auditing environment variables...');

    if (fs.existsSync('.env.example')) {
      const envExample = fs.readFileSync('.env.example', 'utf8');
      const lines = envExample.split('\n');

      lines.forEach((line, index) => {
        if (line.includes('=') && !line.startsWith('#')) {
          const [key, value] = line.split('=');
          
          // Check for default passwords
          if (key.toLowerCase().includes('password') && 
              (value === 'password' || value === '123456' || value === 'admin')) {
            this.issues.push({
              severity: 'HIGH',
              category: 'Configuration',
              description: 'Default password in environment example',
              file: '.env.example',
              line: index + 1,
              recommendation: 'Use strong, unique passwords'
            });
          }

          // Check for missing required variables
          const requiredVars = ['JWT_SECRET', 'DATABASE_URL', 'PRIVATE_KEY'];
          if (requiredVars.includes(key) && (!value || value === 'your_value_here')) {
            this.issues.push({
              severity: 'MEDIUM',
              category: 'Configuration',
              description: `Required environment variable ${key} not properly configured`,
              file: '.env.example',
              line: index + 1,
              recommendation: 'Ensure all required environment variables are set'
            });
          }
        }
      });
    }
  }

  private mapSeverity(severity: string): 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' {
    switch (severity.toLowerCase()) {
      case 'critical': return 'CRITICAL';
      case 'high': return 'HIGH';
      case 'moderate': return 'MEDIUM';
      case 'low': return 'LOW';
      default: return 'MEDIUM';
    }
  }

  private calculateSummary() {
    return {
      critical: this.issues.filter(i => i.severity === 'CRITICAL').length,
      high: this.issues.filter(i => i.severity === 'HIGH').length,
      medium: this.issues.filter(i => i.severity === 'MEDIUM').length,
      low: this.issues.filter(i => i.severity === 'LOW').length
    };
  }

  private calculateOverallScore(summary: any): number {
    const weights = { critical: 10, high: 5, medium: 2, low: 1 };
    const totalIssues = summary.critical * weights.critical + 
                       summary.high * weights.high + 
                       summary.medium * weights.medium + 
                       summary.low * weights.low;
    
    // Score out of 100, where 100 is perfect (no issues)
    return Math.max(0, 100 - totalIssues);
  }

  private async generateReport(report: AuditReport): Promise<void> {
    const reportPath = `security-audit-${Date.now()}.json`;
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

    // Generate human-readable report
    const humanReport = this.generateHumanReadableReport(report);
    const humanReportPath = `security-audit-${Date.now()}.md`;
    fs.writeFileSync(humanReportPath, humanReport);

    logger.info(`Security audit completed. Reports saved to ${reportPath} and ${humanReportPath}`);
    logger.info(`Overall security score: ${report.overallScore}/100`);
    logger.info(`Issues found: ${report.issues.length} (Critical: ${report.summary.critical}, High: ${report.summary.high}, Medium: ${report.summary.medium}, Low: ${report.summary.low})`);
  }

  private generateHumanReadableReport(report: AuditReport): string {
    let markdown = `# Security Audit Report\n\n`;
    markdown += `**Generated:** ${report.timestamp.toISOString()}\n`;
    markdown += `**Overall Score:** ${report.overallScore}/100\n\n`;

    markdown += `## Summary\n\n`;
    markdown += `- **Critical Issues:** ${report.summary.critical}\n`;
    markdown += `- **High Issues:** ${report.summary.high}\n`;
    markdown += `- **Medium Issues:** ${report.summary.medium}\n`;
    markdown += `- **Low Issues:** ${report.summary.low}\n\n`;

    if (report.issues.length > 0) {
      markdown += `## Issues Found\n\n`;

      const groupedIssues = report.issues.reduce((groups, issue) => {
        if (!groups[issue.severity]) groups[issue.severity] = [];
        groups[issue.severity].push(issue);
        return groups;
      }, {} as Record<string, SecurityIssue[]>);

      ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].forEach(severity => {
        if (groupedIssues[severity]) {
          markdown += `### ${severity} Issues\n\n`;
          groupedIssues[severity].forEach((issue, index) => {
            markdown += `#### ${index + 1}. ${issue.description}\n\n`;
            markdown += `**Category:** ${issue.category}\n`;
            if (issue.file) markdown += `**File:** ${issue.file}\n`;
            if (issue.line) markdown += `**Line:** ${issue.line}\n`;
            markdown += `**Recommendation:** ${issue.recommendation}\n\n`;
          });
        }
      });
    } else {
      markdown += `## No Issues Found\n\nCongratulations! No security issues were detected.\n\n`;
    }

    markdown += `## Next Steps\n\n`;
    markdown += `1. Address critical and high severity issues immediately\n`;
    markdown += `2. Plan remediation for medium severity issues\n`;
    markdown += `3. Consider addressing low severity issues in future releases\n`;
    markdown += `4. Run this audit regularly as part of your CI/CD pipeline\n`;

    return markdown;
  }
}

// CLI interface
if (require.main === module) {
  const auditor = new SecurityAuditor();
  auditor.runFullAudit()
    .then(report => {
      process.exit(report.summary.critical > 0 ? 1 : 0);
    })
    .catch(error => {
      logger.error('Security audit failed:', error);
      process.exit(1);
    });
}

export { SecurityAuditor };