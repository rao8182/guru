import { create } from "zustand";
import { getProblems, likeProblemById } from "../services/api";
import { cacheFeed, readCachedFeed } from "../services/cache";
import { Problem } from "../types";

interface ProblemState {
  problems: Problem[];
  categories: string[];
  selectedCategory: string;
  searchQuery: string;
  page: number;
  limit: number;
  hasMore: boolean;
  loading: boolean;
  error?: string;
  cacheTimestamp?: string;
  initialize: () => Promise<void>;
  fetchProblems: (options?: { reset?: boolean }) => Promise<void>;
  setCategory: (category: string) => void;
  setSearchQuery: (query: string) => void;
  likeProblem: (problemId: string) => Promise<void>;
}

function dedupeById(items: Problem[]): Problem[] {
  const map = new Map<string, Problem>();
  for (const item of items) {
    map.set(item.id, item);
  }

  return Array.from(map.values());
}

export const useProblemStore = create<ProblemState>((set, get) => ({
  problems: [],
  categories: ["All"],
  selectedCategory: "All",
  searchQuery: "",
  page: 1,
  limit: 10,
  hasMore: true,
  loading: false,
  initialize: async () => {
    const cached = await readCachedFeed();
    if (cached?.problems?.length) {
      const categories = [
        "All",
        ...Array.from(new Set(cached.problems.map((problem) => problem.category)))
      ];

      set({
        problems: cached.problems,
        categories,
        cacheTimestamp: cached.savedAt
      });
    }

    await get().fetchProblems({ reset: true });
  },
  fetchProblems: async (options = {}) => {
    const { reset = false } = options;
    if (get().loading) {
      return;
    }

    const state = get();
    const nextPage = reset ? 1 : state.page + 1;

    set({ loading: true, error: undefined });

    try {
      const response = await getProblems({
        page: nextPage,
        limit: state.limit,
        category: state.selectedCategory,
        search: state.searchQuery
      });

      const merged = reset
        ? response.data
        : dedupeById([...state.problems, ...response.data]);

      const categories = [
        "All",
        ...Array.from(new Set(merged.map((problem) => problem.category)))
      ];

      set({
        problems: merged,
        categories,
        page: nextPage,
        hasMore: nextPage < response.pagination.totalPages,
        loading: false
      });

      await cacheFeed(merged);
    } catch (error) {
      const cached = await readCachedFeed();
      if (cached?.problems?.length && reset) {
        set({
          problems: cached.problems,
          categories: ["All", ...Array.from(new Set(cached.problems.map((item) => item.category)))],
          loading: false,
          cacheTimestamp: cached.savedAt,
          error: "Offline mode: showing cached feed"
        });
        return;
      }

      set({
        loading: false,
        error: error instanceof Error ? error.message : "Failed to fetch problems"
      });
    }
  },
  setCategory: (category) => {
    set({ selectedCategory: category, page: 1, hasMore: true });
  },
  setSearchQuery: (query) => {
    set({ searchQuery: query, page: 1, hasMore: true });
  },
  likeProblem: async (problemId) => {
    const current = get().problems;
    const optimistic = current.map((problem) =>
      problem.id === problemId ? { ...problem, likes: problem.likes + 1 } : problem
    );
    set({ problems: optimistic });

    try {
      const likes = await likeProblemById(problemId);
      set({
        problems: get().problems.map((problem) =>
          problem.id === problemId ? { ...problem, likes } : problem
        )
      });
    } catch {
      set({ problems: current });
    }
  }
}));
