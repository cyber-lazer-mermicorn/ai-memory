import { MemoryManager } from '../memory';
import { Skill, SkillExecution } from './types';

/**
 * Registry of procedural skills available to agents.
 * Skills are persisted as procedural memories so they survive across sessions.
 */
export class SkillRegistry {
  private memory: MemoryManager;
  private skills: Map<string, Skill> = new Map();

  constructor(agentId: string) {
    this.memory = new MemoryManager(agentId);
  }

  register(skill: Skill): void {
    this.skills.set(skill.id, skill);
    void this.memory.store(
      JSON.stringify(skill),
      'procedural',
      { skillId: skill.id, capability: skill.capability, registered: true }
    );
  }

  get(id: string): Skill | undefined {
    return this.skills.get(id);
  }

  list(): Skill[] {
    return Array.from(this.skills.values());
  }

  findByCapability(capability: string): Skill[] {
    return this.list().filter((s) => s.capability === capability);
  }

  findByTrigger(trigger: string): Skill[] {
    const t = trigger.toLowerCase();
    return this.list().filter((s) => s.triggers.some((tr) => tr.toLowerCase().includes(t)));
  }

  has(id: string): boolean {
    return this.skills.has(id);
  }

  async recordExecution(execution: SkillExecution): Promise<void> {
    await this.memory.store(
      JSON.stringify(execution),
      'episodic',
      { skillId: execution.skillId, success: execution.success, executedAt: execution.executedAt.toISOString() }
    );
  }
}
