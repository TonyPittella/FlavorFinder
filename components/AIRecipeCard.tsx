// components/AIRecipeCard.tsx
// Compact recipe card shown in chat results — links to full recipe detail

import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Image,
} from 'react-native';
import { useRouter } from 'expo-router';

type Props = {
  recipe: {
    id: string;
    title: string;
    cuisine_type?: string;
    total_time?: number;
    image_url?: string;
  };
  onSave?: () => void;
  isSaved?: boolean;
};

export function AIRecipeCard({ recipe, onSave, isSaved }: Props) {
  const router = useRouter();

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={() => router.push(`/recipe/${recipe.id}`)}
      activeOpacity={0.85}
    >
      {recipe.image_url ? (
        <Image source={{ uri: recipe.image_url }} style={styles.image} />
      ) : (
        <View style={styles.imagePlaceholder}>
          <Text style={styles.placeholderEmoji}>🍽️</Text>
        </View>
      )}
      <View style={styles.info}>
        <Text style={styles.title} numberOfLines={2}>
          {recipe.title}
        </Text>
        <View style={styles.meta}>
          {recipe.cuisine_type && (
            <Text style={styles.metaText}>{recipe.cuisine_type}</Text>
          )}
          {recipe.total_time && (
            <Text style={styles.metaText}>⏱ {recipe.total_time} min</Text>
          )}
        </View>
      </View>
      {onSave && (
        <TouchableOpacity style={styles.saveBtn} onPress={onSave}>
          <Text style={styles.saveBtnText}>{isSaved ? '✓' : '＋'}</Text>
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: '#1A1A1A',
    borderRadius: 14,
    overflow: 'hidden',
    marginHorizontal: 16,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  image: {
    width: 80,
    height: 80,
  },
  imagePlaceholder: {
    width: 80,
    height: 80,
    backgroundColor: '#2A1A0A',
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholderEmoji: {
    fontSize: 28,
  },
  info: {
    flex: 1,
    padding: 12,
    justifyContent: 'center',
  },
  title: {
    color: '#F0EDE8',
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
    marginBottom: 4,
  },
  meta: {
    flexDirection: 'row',
    gap: 10,
  },
  metaText: {
    color: '#888',
    fontSize: 12,
  },
  saveBtn: {
    width: 44,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#2A1A0A',
  },
  saveBtnText: {
    color: '#E8A020',
    fontSize: 20,
    fontWeight: '300',
  },
});
