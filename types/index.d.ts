declare module 'claude-code' {
  interface PluginState {
    'quadro-meta': {
      snapshot: null | {
        title: string; status: string; source: string; startedAt: number; endedAt: number | null;
        done: number; total: number; pct: number | null; criteria: string[];
        tasks: {id:number;title:string;status:string;group:string;criterion:string;note:string}[];
      }
    }
  }
}
