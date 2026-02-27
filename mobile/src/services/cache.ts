import AsyncStorage from "@react-native-async-storage/async-storage";
import { Problem } from "../types";

const FEED_CACHE_KEY = "cattle_shorts_feed_cache_v1";

interface FeedCachePayload {
  savedAt: string;
  problems: Problem[];
}

export async function cacheFeed(problems: Problem[]): Promise<void> {
  const payload: FeedCachePayload = {
    savedAt: new Date().toISOString(),
    problems
  };

  await AsyncStorage.setItem(FEED_CACHE_KEY, JSON.stringify(payload));
}

export async function readCachedFeed(): Promise<FeedCachePayload | null> {
  const raw = await AsyncStorage.getItem(FEED_CACHE_KEY);
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as FeedCachePayload;
  } catch {
    await AsyncStorage.removeItem(FEED_CACHE_KEY);
    return null;
  }
}
