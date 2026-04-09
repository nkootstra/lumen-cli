export interface SkillReport {
  sessionId: string;
  skills: Record<string, number>;
  timestamp: string;
}

export interface Config {
  endpoint?: string;
}
