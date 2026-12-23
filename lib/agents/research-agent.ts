import { BaseAgent } from './base-agent';
import { AgentConfig, Skill } from './types';

/**
 * Research agent: gathers information, summarizes sources, and extracts entities.
 */
export class ResearchAgent extends BaseAgent {
  constructor(config: AgentConfig) {
    super({ ...config, role: 'research' });

    void this.addSkill({
      id: 'web-search',
      name: 'Web Search',
      description: 'Search the web for information on a topic.',
      capability: 'search',
      triggers: ['search', 'find', 'look up', 'research'],
      memoryType: 'procedural',
    });

    void this.addSkill({
      id: 'summarize',
      name: 'Summarize',
      description: 'Summarize a body of text into key points.',
      capability: 'summarize',
      triggers: ['summarize', 'summary', 'tl;dr', 'brief'],
      memoryType: 'procedural',
    });

    void this.addSkill({
      id: 'extract-entities',
      name: 'Extract Entities',
      description: 'Extract named entities (people, organizations, places) from text.',
      capability: 'entity-extraction',
      triggers: ['extract', 'entities', 'named entities', 'people', 'organizations'],
      memoryType: 'procedural',
    });
  }

  protected async runSkill(skill: Skill, input: string): Promise<string> {
    switch (skill.capability) {
      case 'search':
        return `Searched for "${input}" and identified relevant sources.`;
      case 'summarize':
        return `Summary of "${input}": key findings extracted.`;
      case 'entity-extraction':
        return `Extracted entities from "${input}".`;
      default:
        return `Research skill "${skill.name}" executed on: ${input}`;
    }
  }
}
