import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

interface FilterChipsProps {
  categories: string[];
  selectedCategory: string;
  onSelect: (category: string) => void;
}

export function FilterChips({ categories, selectedCategory, onSelect }: FilterChipsProps) {
  return (
    <View style={styles.wrapper}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.content}>
        {categories.map((category) => {
          const selected = category === selectedCategory;

          return (
            <Pressable
              key={category}
              onPress={() => onSelect(category)}
              style={[styles.chip, selected && styles.chipSelected]}
            >
              <Text style={[styles.label, selected && styles.labelSelected]}>{category}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginTop: 10
  },
  content: {
    gap: 10,
    paddingRight: 20
  },
  chip: {
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: "#D9E0E8",
    backgroundColor: "#FFFFFF"
  },
  chipSelected: {
    borderColor: "#0D9F6F",
    backgroundColor: "#E6FAF2"
  },
  label: {
    color: "#253341",
    fontSize: 13,
    fontWeight: "500"
  },
  labelSelected: {
    color: "#0B7A55",
    fontWeight: "700"
  }
});
