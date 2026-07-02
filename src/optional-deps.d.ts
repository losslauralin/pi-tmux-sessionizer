declare module "@r3b1s/pi-subagents-deterministic" {
  export interface Spawner {
    spawn(
      agentType: string,
      prompt: string,
      options: Record<string, unknown>,
    ): string | Promise<string>;
  }

  export function setSpawner(spawner: Spawner): void;
  export function setResultProvider(provider: {
    getResult: (agentId: string) => Promise<{
      content: { type: "text"; text: string }[];
      details: unknown;
    } | null>;
  }): void;
}
