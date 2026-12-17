export type Bestand = Record<string, unknown> & {
  series: {
    id: number;
    uid?: string;
    start: string;
    m: string;
    count: number;
  }[];
  boxes: ({ id: number; num: number } | null)[];
  extra?: {
    status?: Record<string, string>;
    transfers?: Record<string, string>;
    orders?: { orders: { cancelled?: boolean; reserved: string[] }[] };
    events?: { id: number; at: string; text: string }[];
  };
  laying: string[];
};
export function validate(data: unknown): asserts data is Bestand;
