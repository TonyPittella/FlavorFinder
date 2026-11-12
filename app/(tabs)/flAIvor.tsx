// app/(tabs)/flAIvor.tsx
// FlavorFinder AI Chef — returns recipe cards, not prose

import React, { useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChatBubble } from '@/components/ChatBubble';
import { RecipeCard, Recipe } from '@/components/RecipeCard';
import { chatWithChef, generateModifiedRecipe, ChatMessage, RecipeMatch } from '@/lib/groq';
import { hybridSearch, getFullRecipe } from '@/lib/recipeSearch';
import { saveUserRecipe } from '@/lib/userRecipes';

// ─── Types ───────────────────────────────────────────────────────────────────

type MessageItem =
  | { type: 'bubble'; id: string; role: 'user' | 'assistant'; content: string; isLoading?: boolean }
  | { type: 'recipes'; id: string; recipes: Recipe[] }
  | { type: 'modify_action'; id: string; baseRecipeId: string; baseRecipeTitle: string }
  | {
      type: 'modified_recipe';
      id: string;
      baseRecipeId: string;
      title: string;
      modifications: string;
      adaptedIngredients: string[];
      adaptedInstructions: string;
    };

// public_recipes.ingredients can be an array or a newline/comma-separated string
function toIngredientList(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map((s) => String(s).trim()).filter(Boolean);
  return String(raw).split(/\n|,/).map((s) => s.trim()).filter(Boolean);
}

// ─── Suggestion chips ────────────────────────────────────────────────────────

const STARTER_PROMPTS = [
  "I have chicken, rice, and peppers 🌶️",
  "Something cozy and low effort tonight",
  "High protein, under 30 minutes",
  "I'm in a pasta mood 🍝",
  "Use up some leftover veggies",
];

// ─── Component ───────────────────────────────────────────────────────────────

export default function ChatScreen() {
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [conversationHistory, setConversationHistory] = useState<ChatMessage[]>([]);
  const [savedRecipes, setSavedRecipes] = useState<Set<string>>(new Set());
  // Recipes shown in the last search — lets follow-ups like "make that vegan" find their base recipe
  const [lastMatches, setLastMatches] = useState<RecipeMatch[]>([]);
  const flatListRef = useRef<FlatList>(null);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
  }, []);

  const addMessage = useCallback((msg: MessageItem) => {
    setMessages((prev) => [...prev, msg]);
    scrollToBottom();
  }, [scrollToBottom]);

  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim() || isLoading) return;

    const userText = text.trim();
    setInputText('');
    setIsLoading(true);

    addMessage({ type: 'bubble', id: `user-${Date.now()}`, role: 'user', content: userText });

    const loadingId = `loading-${Date.now()}`;
    addMessage({ type: 'bubble', id: loadingId, role: 'assistant', content: '', isLoading: true });

    try {
      const newHistory: ChatMessage[] = [
        ...conversationHistory,
        { role: 'user', content: userText },
      ];

      // Step 1: get intent + distilled search query from Groq.
      // Previously shown recipes are passed so it can resolve "that one" for modify requests.
      const aiResponse = await chatWithChef(newHistory, lastMatches);

      // Modify: fetch the full base recipe and have the LLM adapt it
      if (aiResponse.intent === 'modify' && lastMatches.length > 0) {
        const wanted = aiResponse.recipeTitle?.toLowerCase().trim();
        const base =
          (wanted && lastMatches.find((m) => m.title.toLowerCase() === wanted)) ||
          (wanted && lastMatches.find((m) => m.title.toLowerCase().includes(wanted) || wanted.includes(m.title.toLowerCase()))) ||
          lastMatches[0];

        const full = await getFullRecipe(base.id);
        if (!full) throw new Error(`Couldn't load "${base.title}" to modify it.`);

        const modified = await generateModifiedRecipe(
          {
            id: full.id,
            title: full.title,
            instructions: Array.isArray(full.instructions) ? full.instructions.join('\n') : full.instructions ?? '',
            ingredients: toIngredientList(full.ingredients),
          },
          userText
        );

        setMessages((prev) => prev.filter((m) => m.id !== loadingId));
        addMessage({
          type: 'bubble',
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          content: aiResponse.message || `Here's "${base.title}" adapted for you:`,
        });
        addMessage({
          type: 'modified_recipe',
          id: `modified-${Date.now()}`,
          baseRecipeId: base.id,
          title: modified.title,
          modifications: modified.modifications,
          adaptedIngredients: modified.adaptedIngredients ?? [],
          adaptedInstructions: modified.adaptedInstructions ?? '',
        });

        setConversationHistory([
          ...newHistory,
          { role: 'assistant', content: `Modified "${base.title}" into "${modified.title}": ${modified.modifications}` },
        ]);
        return;
      }

      let recipes: Recipe[] = [];
      let assistantMessage = aiResponse.message;

      if (aiResponse.intent !== 'chat' && aiResponse.intent !== 'modify') {
        // Step 2: retrieve — use the LLM's distilled query, fall back to raw text
        const rows = await hybridSearch(aiResponse.searchQuery || userText, 5);

        if (rows.length > 0) {
          const matches: RecipeMatch[] = rows.map((r: any) => ({
            id: r.id,
            title: r.title,
            cuisine_type: r.cuisine_type ?? 'Unknown',
            total_time: r.total_time ?? 0,
            instructions: r.instructions ?? '',
            similarity: r.similarity ?? 0,
          }));
          setLastMatches(matches);

          // Step 3: augmented generation — answer grounded in the retrieved recipes
          const grounded = await chatWithChef(newHistory, matches);
          assistantMessage = grounded.message;
        }

        recipes = rows.map((r: any) => ({
          id: r.id,
          title: r.title,
          cuisine_type: r.cuisine_type ?? undefined,
          difficulty: r.difficulty ?? undefined,
          totalTime: r.total_time ? `${r.total_time} min` : undefined,
          servings: r.servings ?? undefined,
          image_url: r.image_url ?? undefined,
        }));
      }

      // Remove loading bubble
      setMessages((prev) => prev.filter((m) => m.id !== loadingId));

      if (recipes.length > 0) {
        // Show the grounded reply (or a brief label) then the cards
        addMessage({
          type: 'bubble',
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          content: assistantMessage || `Here are ${recipes.length} recipes for you:`,
        });
        addMessage({ type: 'recipes', id: `recipes-${Date.now()}`, recipes });
      } else {
        // No results — fall back to the conversational message
        addMessage({
          type: 'bubble',
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          content: aiResponse.message || "I couldn't find recipes for that. Try describing different ingredients or a craving!",
        });
      }

      setConversationHistory([
        ...newHistory,
        { role: 'assistant', content: assistantMessage },
      ]);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== loadingId));
      const msg = err instanceof Error ? err.message : 'Something went wrong. Try again!';
      addMessage({ type: 'bubble', id: `error-${Date.now()}`, role: 'assistant', content: `Oops! ${msg}` });
    } finally {
      setIsLoading(false);
    }
  }, [isLoading, conversationHistory, lastMatches, addMessage]);

  const handleSaveRecipe = useCallback(async (recipe: Recipe) => {
    try {
      const saved = await saveUserRecipe({
        baseRecipeId: recipe.id,
        title: recipe.title,
        adaptedIngredients: [],
        adaptedInstructions: '',
        modificationsSummary: 'Saved from AI chat',
      });
      if (saved) {
        setSavedRecipes((prev) => new Set([...prev, recipe.id]));
        Alert.alert('Saved!', `"${recipe.title}" added to your recipes.`);
      }
    } catch {
      Alert.alert('Sign in required', 'Create an account to save recipes.');
    }
  }, []);

  // Saves the adapted version to user_recipes — the original public recipe is untouched
  const handleSaveModified = useCallback(async (item: Extract<MessageItem, { type: 'modified_recipe' }>) => {
    try {
      const saved = await saveUserRecipe({
        baseRecipeId: item.baseRecipeId,
        title: item.title,
        adaptedIngredients: item.adaptedIngredients,
        adaptedInstructions: item.adaptedInstructions,
        modificationsSummary: item.modifications,
      });
      if (saved) {
        setSavedRecipes((prev) => new Set([...prev, item.id]));
        Alert.alert('Saved!', `"${item.title}" added to your recipes.`);
      }
    } catch {
      Alert.alert('Sign in required', 'Create an account to save recipes.');
    }
  }, []);

  // ─── Render item ─────────────────────────────────────────────────────────

  const renderItem = useCallback(({ item }: { item: MessageItem }) => {
    if (item.type === 'bubble') {
      return (
        <ChatBubble role={item.role} content={item.content} isLoading={item.isLoading} />
      );
    }

    if (item.type === 'recipes') {
      return (
        <View style={styles.cardGroup}>
          {item.recipes.map((recipe) => (
            <RecipeCard
              key={recipe.id}
              recipe={recipe}
              onSave={() => handleSaveRecipe(recipe)}
              isSaved={savedRecipes.has(recipe.id)}
            />
          ))}
        </View>
      );
    }

    if (item.type === 'modify_action') {
      return null;
    }

    if (item.type === 'modified_recipe') {
      const isSaved = savedRecipes.has(item.id);
      return (
        <View style={styles.modifiedCard}>
          <Text style={styles.modifiedTitle}>{item.title}</Text>
          {!!item.modifications && <Text style={styles.modifiedSummary}>{item.modifications}</Text>}
          <Text style={styles.modifiedHeading}>Ingredients</Text>
          {item.adaptedIngredients.map((ing, i) => (
            <Text key={i} style={styles.modifiedBody}>• {ing}</Text>
          ))}
          <Text style={styles.modifiedHeading}>Instructions</Text>
          <Text style={styles.modifiedBody}>{item.adaptedInstructions}</Text>
          <TouchableOpacity
            style={[styles.modifiedSaveBtn, isSaved && styles.sendBtnDisabled]}
            onPress={() => handleSaveModified(item)}
            disabled={isSaved}
          >
            <Text style={styles.modifiedSaveText}>{isSaved ? 'Saved ✓' : 'Save my version'}</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return null;
  }, [savedRecipes, handleSaveRecipe, handleSaveModified]);

  const showEmpty = messages.length === 0;

  // ─── Render ──────────────────────────────────────────────────────────────

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}
      >
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Chef AI 🍳</Text>
          <Text style={styles.headerSub}>Tell me what's in your fridge or what you're craving</Text>
        </View>

        {showEmpty ? (
          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.emptyContainer}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.emptyTitle}>What are we cooking?</Text>
            <Text style={styles.emptyBody}>
              Tell me what's in your fridge, describe a craving, or ask for something specific.
            </Text>
            <View style={styles.chips}>
              {STARTER_PROMPTS.map((prompt) => (
                <TouchableOpacity
                  key={prompt}
                  style={styles.chip}
                  onPress={() => sendMessage(prompt)}
                  activeOpacity={0.75}
                >
                  <Text style={styles.chipText}>{prompt}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
        ) : (
          <FlatList
            ref={flatListRef}
            data={messages}
            renderItem={renderItem}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.messageList}
            onContentSizeChange={scrollToBottom}
            keyboardShouldPersistTaps="handled"
          />
        )}

        <View style={styles.inputBar}>
          <TextInput
            style={styles.input}
            value={inputText}
            onChangeText={setInputText}
            placeholder="What's in your fridge? What are you craving?"
            placeholderTextColor="#555"
            multiline
            maxLength={500}
            onSubmitEditing={() => sendMessage(inputText)}
            editable={!isLoading}
          />
          <TouchableOpacity
            style={[styles.sendBtn, (!inputText.trim() || isLoading) && styles.sendBtnDisabled]}
            onPress={() => sendMessage(inputText)}
            disabled={!inputText.trim() || isLoading}
          >
            {isLoading ? (
              <ActivityIndicator size="small" color="#0D0D0D" />
            ) : (
              <Text style={styles.sendBtnText}>↑</Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0D0D0D' },
  flex: { flex: 1 },
  header: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1E1E1E',
  },
  headerTitle: { color: '#F0EDE8', fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
  headerSub: { color: '#666', fontSize: 13, marginTop: 2 },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
    paddingBottom: 40,
  },
  emptyTitle: {
    color: '#F0EDE8',
    fontSize: 26,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 12,
    letterSpacing: -0.5,
  },
  emptyBody: {
    color: '#666',
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 32,
  },
  chips: { width: '100%', gap: 10 },
  chip: {
    backgroundColor: '#1A1A1A',
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  chipText: { color: '#C8C4BE', fontSize: 14, textAlign: 'center' },
  messageList: { paddingTop: 12, paddingBottom: 12 },
  cardGroup: {
    marginHorizontal: 12,
    marginVertical: 8,
    gap: 0,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingBottom: Platform.OS === 'ios' ? 24 : 12,
    borderTopWidth: 1,
    borderTopColor: '#1E1E1E',
    backgroundColor: '#0D0D0D',
    gap: 10,
  },
  input: {
    flex: 1,
    backgroundColor: '#1A1A1A',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 11,
    paddingBottom: 11,
    color: '#F0EDE8',
    fontSize: 15,
    maxHeight: 120,
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#E8A020',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendBtnDisabled: { backgroundColor: '#2A2A2A' },
  sendBtnText: { color: '#0D0D0D', fontSize: 20, fontWeight: '700', marginTop: -2 },
  modifiedCard: {
    marginHorizontal: 12,
    marginVertical: 8,
    padding: 16,
    backgroundColor: '#1A1A1A',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  modifiedTitle: { color: '#F0EDE8', fontSize: 18, fontWeight: '700', marginBottom: 6 },
  modifiedSummary: { color: '#E8A020', fontSize: 13, marginBottom: 10 },
  modifiedHeading: { color: '#F0EDE8', fontSize: 14, fontWeight: '700', marginTop: 10, marginBottom: 4 },
  modifiedBody: { color: '#C8C4BE', fontSize: 14, lineHeight: 20 },
  modifiedSaveBtn: {
    marginTop: 14,
    backgroundColor: '#E8A020',
    borderRadius: 20,
    paddingVertical: 10,
    alignItems: 'center',
  },
  modifiedSaveText: { color: '#0D0D0D', fontSize: 14, fontWeight: '700' },
});
