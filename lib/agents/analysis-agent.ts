import { BaseAgent } from './base-agent';
import { AgentConfig, Skill } from './types';

/**
 * Analysis agent: analyzes data, detects patterns, and summarizes findings.
 */
export class AnalysisAgent extends BaseAgent {
  constructor(config: AgentConfig) {
    super({ ...config, role: 'analysis' });

    void this.addSkill({
      id: 'analyze-data',
      name: 'Analyze Data',
      description: 'Analyze a dataset and surface metrics and trends.',
      capability: 'data-analysis',
      triggers: ['analyze', 'metrics', 'trends', 'statistics', 'data'],
      memoryType: 'procedural',
    });

    void this.addSkill({
      id: 'detect-patterns',
      name: 'Detect Patterns',
      description: 'Detect recurring patterns and anomalies in data.',
      capability: 'pattern-detection',
      triggers: ['pattern', 'anomaly', 'outlier', 'recurring', 'correlation'],
      memoryType: 'procedural',
    });

    void this.addSkill({
      id: 'summarize-findings',
      name: 'Summarize Findings',
      description: 'Summarize analysis findings into a concise report.',
      capability: 'findings-summary',
      triggers: ['findings', 'report', 'conclusion', 'insights'],
      memoryType: 'procedural',
    });
  }

  protected async runSkill(skill: Skill, input: string): Promise<string> {
    switch (skill.capability) {
      case 'data-analysis':
        return `Analyzed data for: ${input}`;
      case 'pattern-detection':
        return `Detected patterns in: ${input}`;
      case 'findings-summary':
        return `Summarized findings for: ${input}`;
      default:
        return `Analysis skill "${skill.name}" executed on: ${input}`;
    }
  }
}
