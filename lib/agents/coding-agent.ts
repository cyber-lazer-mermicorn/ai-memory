import { BaseAgent } from './base-agent';
import { AgentConfig, Skill } from './types';

/**
 * Coding agent: writes, debugs, and reviews code.
 */
export class CodingAgent extends BaseAgent {
  constructor(config: AgentConfig) {
    super({ ...config, role: 'coding' });

    void this.addSkill({
      id: 'write-code',
      name: 'Write Code',
      description: 'Generate code for a described requirement.',
      capability: 'code-generation',
      triggers: ['write', 'generate', 'create code', 'implement'],
      memoryType: 'procedural',
    });

    void this.addSkill({
      id: 'debug',
      name: 'Debug',
      description: 'Diagnose and suggest fixes for errors or stack traces.',
      capability: 'debug',
      triggers: ['debug', 'fix', 'error', 'stack trace', 'bug'],
      memoryType: 'procedural',
    });

    void this.addSkill({
      id: 'review-code',
      name: 'Review Code',
      description: 'Review code for correctness, style, and best practices.',
      capability: 'code-review',
      triggers: ['review', 'lint', 'best practices', 'audit'],
      memoryType: 'procedural',
    });
  }

  protected async runSkill(skill: Skill, input: string): Promise<string> {
    switch (skill.capability) {
      case 'code-generation':
        return `Generated code for: ${input}`;
      case 'debug':
        return `Diagnosed issue in: ${input}`;
      case 'code-review':
        return `Reviewed code: ${input}`;
      default:
        return `Coding skill "${skill.name}" executed on: ${input}`;
    }
  }
}
