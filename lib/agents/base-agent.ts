import { MemoryManager, ConversationHistory, KnowledgeGraph } from '../memory';
import { SkillRegistry } from './skill';
import {
  AgentConfig,
  AgentRole,
  Skill,
  SkillExecution,
  AgentMemoryStats,
  MemoryType,
} from './types';

/**
 * Base class for specialized agents. Every agent has persistent episodic,
 * semantic, and procedural (skill) memory plus a conversation history and
 * knowledge graph.
 */
export class BaseAgent {
  readonly agentId: string;
  readonly name: string;
  readonly role: AgentRole;
  readonly description: string;

  protected memory: MemoryManager;
  protected history: ConversationHistory;
  protected graph: KnowledgeGraph;
  protected skills: SkillRegistry;

  constructor(config: AgentConfig) {
    this.agentId = config.agentId;
    this.name = config.name;
    this.role = config.role;
    this.description = config.description ?? '';

    this.memory = new MemoryManager(this.agentId);
    this.history = new ConversationHistory(this.agentId);
    this.graph = new KnowledgeGraph(this.agentId);
    this.skills = new SkillRegistry(this.agentId);
  }

  async say(role: 'user' | 'assistant', content: string): Promise<void> {
    await this.history.addMessage(role, content);
    await this.memory.store(content, 'episodic', { role, agent: this.name });
  }

  async recall(query: string, limit = 5) {
    return this.memory.recall(query, limit);
  }

  async learn(content: string, metadata?: Record<string, any>): Promise<void> {
    await this.memory.store(content, 'semantic', metadata);
  }

  async addSkill(skill: Skill): Promise<void> {
    this.skills.register(skill);
  }

  listSkills(): Skill[] {
    return this.skills.list();
  }

  hasSkill(id: string): boolean {
    return this.skills.has(id);
  }

  findSkillByCapability(capability: string): Skill[] {
    return this.skills.findByCapability(capability);
  }

  findSkillByTrigger(trigger: string): Skill[] {
    return this.skills.findByTrigger(trigger);
  }

  async executeSkill(skillId: string, input: string): Promise<string> {
    const skill = this.skills.get(skillId);
    if (!skill) {
      throw new Error(`Skill ${skillId} not found for agent ${this.name}`);
    }

    const output = await this.runSkill(skill, input);

    const execution: SkillExecution = {
      skillId,
      agentId: this.agentId,
      input,
      output,
      success: true,
      executedAt: new Date(),
    };
    await this.skills.recordExecution(execution);
    await this.say('assistant', `Used skill "${skill.name}": ${output}`);
    return output;
  }

  /**
   * Subclasses override to implement skill-specific logic.
   */
  protected async runSkill(_skill: Skill, _input: string): Promise<string> {
    throw new Error(`runSkill not implemented for agent ${this.name}`);
  }

  async getStats(): Promise<AgentMemoryStats> {
    const stats = await this.memory.getStats();
    return {
      total: stats.total,
      byType: stats.byType as Record<MemoryType, number>,
      skills: this.skills.list().length,
      avgImportance: stats.avgImportance,
    };
  }

  async addEntity(name: string, type: string, properties?: Record<string, any>) {
    return this.graph.addEntity(name, type, properties);
  }

  async addRelation(fromEntity: string, toEntity: string, relationType: string) {
    return this.graph.addRelation(fromEntity, toEntity, relationType);
  }

  async getGraph() {
    return this.graph.getGraph();
  }
}
