import { MemoryType } from '../memory';

export type AgentRole = 'research' | 'coding' | 'analysis' | 'general';

export interface AgentConfig {
  agentId: string;
  name: string;
  role: AgentRole;
  description?: string;
}

export interface Skill {
  id: string;
  name: string;
  description: string;
  capability: string;
  triggers: string[];
  memoryType: MemoryType;
  metadata?: Record<string, any>;
}

export interface SkillExecution {
  skillId: string;
  agentId: string;
  input: string;
  output: string;
  success: boolean;
  executedAt: Date;
}

export interface AgentMemoryStats {
  total: number;
  byType: Record<MemoryType, number>;
  skills: number;
  avgImportance: number;
}
