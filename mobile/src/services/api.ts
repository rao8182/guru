import { PaginatedResponse, Problem } from "../types";

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    },
    ...init
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`API ${response.status}: ${text}`);
  }

  return (await response.json()) as T;
}

export async function getProblems(params: {
  page?: number;
  limit?: number;
  category?: string;
  search?: string;
}): Promise<PaginatedResponse<Problem>> {
  const query = new URLSearchParams();
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  if (params.category && params.category !== "All") query.set("category", params.category);
  if (params.search?.trim()) query.set("search", params.search.trim());

  return request<PaginatedResponse<Problem>>(`/problems?${query.toString()}`);
}

export async function getProblemById(id: string): Promise<Problem> {
  const response = await request<{ data: Problem }>(`/problems/${id}`);
  return response.data;
}

export async function likeProblemById(id: string): Promise<number> {
  const response = await request<{ data: { likes: number } }>(`/problems/${id}/like`, {
    method: "POST"
  });
  return response.data.likes;
}

export async function searchProblems(q: string): Promise<Problem[]> {
  const response = await request<{ data: Problem[] }>(`/search?q=${encodeURIComponent(q)}`);
  return response.data;
}
