export interface ScriptJson {
  hook: string;
  problem: string;
  cause: string;
  solution: string;
  dosage: string;
  reasoning: string;
  closing: string;
}

export interface Media {
  id: string;
  imageUrl: string;
}

export interface Problem {
  id: string;
  title: string;
  category: string;
  rawPrescription: string;
  aiScriptJSON: ScriptJson;
  images: Media[];
  likes: number;
  comments: number;
  createdAt: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
