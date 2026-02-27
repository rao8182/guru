import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  SafeAreaView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  Pressable
} from "react-native";
import * as Speech from "expo-speech";
import Animated, { FadeInUp } from "react-native-reanimated";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../navigation/AppNavigator";
import { getProblemById } from "../services/api";
import { buildNarrationSections, resolveHindiVoice, stopNarration } from "../services/audio";
import { trackEvent } from "../services/analytics";
import { useProblemStore } from "../store/useProblemStore";
import { Problem } from "../types";

type Props = NativeStackScreenProps<RootStackParamList, "Detail">;

export function DetailScreen({ route }: Props) {
  const { problemId } = route.params;
  const allProblems = useProblemStore((state) => state.problems);
  const initialProblem = allProblems.find((item) => item.id === problemId);

  const [problem, setProblem] = useState<Problem | null>(initialProblem ?? null);
  const [loading, setLoading] = useState(!initialProblem);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeAudioIndex, setActiveAudioIndex] = useState(0);
  const [currentViewIndex, setCurrentViewIndex] = useState(0);

  const playingRef = useRef(false);
  const flatListRef = useRef<FlatList<{ label: string; text: string }> | null>(null);
  const { width } = useWindowDimensions();

  const sections = useMemo(() => {
    if (!problem) {
      return [];
    }

    return buildNarrationSections(problem.aiScriptJSON).map((item) => ({
      label: item.label,
      text: item.text
    }));
  }, [problem]);

  useEffect(() => {
    if (problem) {
      trackEvent("problem_viewed", { problemId: problem.id });
      return;
    }

    setLoading(true);
    void getProblemById(problemId)
      .then((loaded) => {
        setProblem(loaded);
        trackEvent("problem_viewed", { problemId: loaded.id });
      })
      .finally(() => setLoading(false));
  }, [problemId, problem]);

  useEffect(() => {
    return () => {
      playingRef.current = false;
      stopNarration();
    };
  }, []);

  const playFrom = async (startIndex: number) => {
    if (!sections.length || !problem) {
      return;
    }

    playingRef.current = true;
    setIsPlaying(true);

    const voice = await resolveHindiVoice();

    const speakAt = (index: number) => {
      if (!playingRef.current) {
        return;
      }

      if (index >= sections.length) {
        playingRef.current = false;
        setIsPlaying(false);
        return;
      }

      setActiveAudioIndex(index);
      flatListRef.current?.scrollToIndex({ index, animated: true });

      Speech.speak(`${sections[index].label}. ${sections[index].text}`, {
        language: "hi-IN",
        rate: 0.9,
        voice,
        onDone: () => speakAt(index + 1),
        onStopped: () => {
          setIsPlaying(false);
        },
        onError: () => {
          setIsPlaying(false);
        }
      });
    };

    speakAt(startIndex);
    trackEvent("audio_played", {
      problemId: problem.id,
      startSection: startIndex
    });
  };

  const togglePlayback = () => {
    if (isPlaying) {
      playingRef.current = false;
      stopNarration();
      setIsPlaying(false);
      return;
    }

    void playFrom(activeAudioIndex || currentViewIndex);
  };

  if (loading) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!problem) {
    return (
      <View style={styles.loadingWrap}>
        <Text>Problem not found</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <Text style={styles.title}>{problem.title}</Text>
        <Text style={styles.category}>{problem.category}</Text>

        <View style={styles.audioPanel}>
          <Text style={styles.audioLabel}>Narration</Text>
          <Pressable onPress={togglePlayback} style={styles.audioButton}>
            <Text style={styles.audioButtonText}>{isPlaying ? "Pause" : "Play"}</Text>
          </Pressable>
        </View>

        <FlatList
          ref={flatListRef}
          data={sections}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(item) => item.label}
          renderItem={({ item, index }) => {
            const active = isPlaying && index === activeAudioIndex;

            return (
              <View style={[styles.slide, { width: width - 32 }]}>
                <Animated.View
                  entering={FadeInUp.delay(index * 40).duration(320)}
                  style={[styles.block, active && styles.blockActive]}
                >
                  <Text style={styles.blockTitle}>{item.label}</Text>
                  <Text style={styles.blockText}>{item.text}</Text>
                </Animated.View>
              </View>
            );
          }}
          onMomentumScrollEnd={(event) => {
            const index = Math.round(event.nativeEvent.contentOffset.x / (width - 32));
            setCurrentViewIndex(index);
            if (!isPlaying) {
              setActiveAudioIndex(index);
            }
          }}
          getItemLayout={(_data, index) => ({
            length: width - 32,
            offset: (width - 32) * index,
            index
          })}
        />

        <Text style={styles.hint}>Swipe left/right to move through Hook, Problem, Cause, Solution, Dosage, Reasoning, Closing.</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F1F6FA"
  },
  container: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 10
  },
  loadingWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center"
  },
  title: {
    fontSize: 23,
    fontWeight: "800",
    color: "#112130"
  },
  category: {
    marginTop: 4,
    color: "#486079",
    fontSize: 13
  },
  audioPanel: {
    marginTop: 14,
    marginBottom: 14,
    backgroundColor: "#E9F5FF",
    borderRadius: 14,
    padding: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center"
  },
  audioLabel: {
    color: "#1A3C5A",
    fontWeight: "700"
  },
  audioButton: {
    backgroundColor: "#165E8B",
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 16
  },
  audioButtonText: {
    color: "#FFFFFF",
    fontWeight: "700"
  },
  slide: {
    justifyContent: "center",
    alignItems: "center"
  },
  block: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#DBE4EE",
    padding: 18,
    minHeight: 300
  },
  blockActive: {
    borderColor: "#008E67",
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 }
  },
  blockTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#203345",
    marginBottom: 12
  },
  blockText: {
    fontSize: 17,
    lineHeight: 26,
    color: "#2D3F50"
  },
  hint: {
    marginTop: 14,
    fontSize: 12,
    color: "#5F7386"
  }
});
