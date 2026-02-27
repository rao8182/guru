import React from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { Problem } from "../types";

interface ProblemCardProps {
  problem: Problem;
  onOpen: () => void;
  onLike: () => void;
  onAudio: () => void;
}

export function ProblemCard({ problem, onOpen, onLike, onAudio }: ProblemCardProps) {
  return (
    <Animated.View entering={FadeInDown.duration(280)}>
      <Pressable style={styles.card} onPress={onOpen}>
        <View style={styles.headerRow}>
          <View style={styles.titleWrap}>
            <Text style={styles.title}>{problem.title}</Text>
            <Text style={styles.category}>{problem.category}</Text>
          </View>

          <Pressable onPress={onAudio} style={styles.audioButton}>
            <Text style={styles.audioButtonLabel}>ऑडियो</Text>
          </Pressable>
        </View>

        <Text style={styles.status}>समाधान उपलब्ध</Text>

        {problem.images.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.carousel}
            contentContainerStyle={styles.carouselContent}
          >
            {problem.images.map((image) => (
              <Image key={image.id} source={{ uri: image.imageUrl }} style={styles.image} />
            ))}
          </ScrollView>
        ) : (
          <View style={styles.imagePlaceholder}>
            <Text style={styles.imagePlaceholderLabel}>कोई चित्र उपलब्ध नहीं</Text>
          </View>
        )}

        <View style={styles.footerRow}>
          <Pressable onPress={onLike} style={styles.likeButton}>
            <Text style={styles.likeLabel}>Like</Text>
          </Pressable>
          <Text style={styles.likes}>{problem.likes} likes</Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#DDE4EC",
    padding: 14,
    marginBottom: 14,
    gap: 10
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12
  },
  titleWrap: {
    flex: 1,
    gap: 4
  },
  title: {
    fontSize: 17,
    fontWeight: "700",
    color: "#1D2733"
  },
  category: {
    fontSize: 12,
    color: "#5C6E80"
  },
  status: {
    color: "#008C60",
    fontWeight: "700",
    fontSize: 14
  },
  audioButton: {
    backgroundColor: "#0D9F6F",
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 12
  },
  audioButtonLabel: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 12
  },
  carousel: {
    marginTop: 2
  },
  carouselContent: {
    gap: 10,
    paddingRight: 8
  },
  image: {
    width: 220,
    height: 130,
    borderRadius: 12,
    backgroundColor: "#EEF2F6"
  },
  imagePlaceholder: {
    backgroundColor: "#F0F5FA",
    borderRadius: 12,
    paddingVertical: 20,
    alignItems: "center"
  },
  imagePlaceholderLabel: {
    color: "#61758A",
    fontSize: 12
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10
  },
  likeButton: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#C8D3DF",
    paddingVertical: 6,
    paddingHorizontal: 12
  },
  likeLabel: {
    color: "#2D3F52",
    fontSize: 13,
    fontWeight: "600"
  },
  likes: {
    color: "#586A7C",
    fontSize: 13
  }
});
