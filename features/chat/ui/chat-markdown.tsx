import { memo, useCallback, useMemo } from 'react';
import { Linking } from 'react-native';
import { EnrichedMarkdownText, type MarkdownStyle } from 'react-native-enriched-markdown';

import type { CodePalette } from '@/shared/ui/theme/theme';
import { withAlpha } from '@/shared/ui/theme/color';
import { copyHaptic } from '@/shared/platform/haptics';
import { accentTranscriptMarkdown } from '@/features/chat/model/composer-accent';

const allowedLinkProtocols = new Set(['http:', 'https:', 'mailto:', 'tel:']);

// The renderer parses LaTeX by default; pin it so a future library default
// cannot silently turn agent-authored math back into literal dollar signs.
const MD4C_FLAGS = { latexMath: true } as const;

function openMarkdownLink(url: string) {
  try {
    if (!allowedLinkProtocols.has(new URL(url).protocol.toLowerCase())) {
      return;
    }
  } catch {
    return;
  }

  void Linking.openURL(url).catch(() => undefined);
}

type MarkdownTextProps = {
  codePalette: CodePalette;
  color: string;
  fontSize: number;
  mutedColor: string;
  text: string;
  tokenColor: string;
};

function MarkdownTextImpl({ text, color, fontSize, mutedColor, codePalette, tokenColor }: MarkdownTextProps) {
  const scale = fontSize / 16;
  const markdown = useMemo(() => accentTranscriptMarkdown(text), [text]);
  const handleCopyPress = useCallback(() => {
    copyHaptic();
  }, []);
  const markdownStyle = useMemo<MarkdownStyle>(() => ({
    // Breathing room: paragraphs and headings previously collided, which read as
    // a wall. Tints derive from the text color so they adapt light/dark.
    paragraph: { fontSize, color, lineHeight: 26 * scale, marginBottom: 10 * scale },
    // Top-level headings carry the accent so structure reads at a glance; minor
    // headings stay in text color to preserve hierarchy. Margins tightened a touch.
    h1: { fontSize: 24 * scale, fontWeight: '700', color: tokenColor, marginTop: 14 * scale, marginBottom: 6 * scale },
    h2: { fontSize: 18 * scale, fontWeight: '700', color: tokenColor, marginTop: 12 * scale, marginBottom: 6 * scale },
    h3: { fontSize: 16 * scale, fontWeight: '700', color, marginTop: 10 * scale, marginBottom: 4 * scale },
    h4: { fontSize: 15 * scale, fontWeight: '700', color, marginTop: 10 * scale, marginBottom: 4 * scale },
    h5: { fontSize: 14 * scale, fontWeight: '700', color, marginTop: 10 * scale, marginBottom: 4 * scale },
    h6: { fontSize: 13 * scale, fontWeight: '700', color, marginTop: 10 * scale, marginBottom: 4 * scale },
    list: { fontSize, color, lineHeight: 26 * scale, bulletColor: tokenColor, markerColor: tokenColor, gapWidth: 10 },
    link: { color: tokenColor, underline: true },
    linkVariants: {
      '^mention:': { color: tokenColor, underline: false, fontWeight: 'bold' },
      '^command:': { color: tokenColor, underline: false, fontWeight: 'bold' },
    },
    code: { fontSize: 15 * scale, color: tokenColor, backgroundColor: withAlpha(tokenColor, 0.10) },
    codeBlock: {
      fontSize: 15 * scale,
      lineHeight: 22 * scale,
      color,
      backgroundColor: codePalette.background,
      borderColor: codePalette.border,
      syntaxColors: codePalette.syntax,
      padding: 14,
      borderRadius: 14,
    },
    // Clear the renderer's light default so dark-theme blockquotes and the
    // nested code spans drawn over them stay dark.
    blockquote: { color, fontSize: 15 * scale, borderColor: mutedColor, borderWidth: 3, backgroundColor: 'transparent' },
    // Block math default is a light gray panel with a fixed text color; follow
    // the active theme instead. Inline math inherits the paragraph color.
    math: { fontSize: 18 * scale, color, backgroundColor: codePalette.background, padding: 12, marginTop: 4, marginBottom: 12, textAlign: 'center' },
    inlineMath: { color },
    table: {
      fontSize: 15 * scale,
      lineHeight: 20 * scale,
      color,
      borderColor: mutedColor,
      borderRadius: 8,
      headerBackgroundColor: withAlpha(color, 0.12),
      headerTextColor: color,
      rowEvenBackgroundColor: 'transparent',
      rowOddBackgroundColor: withAlpha(color, 0.05),
      cellPaddingHorizontal: 8,
      cellPaddingVertical: 6,
    },
    thematicBreak: { color: mutedColor },
  }), [codePalette, color, fontSize, mutedColor, scale, tokenColor]);

  return (
    <EnrichedMarkdownText
      markdown={markdown}
      flavor="github"
      md4cFlags={MD4C_FLAGS}
      selectable
      containerStyle={{ alignSelf: 'stretch', minWidth: 0 }}
      markdownStyle={markdownStyle}
      onLinkPress={({ url }) => openMarkdownLink(url)}
      onCopyPress={handleCopyPress}
    />
  );
}

// Keep the transcript boundary memoized; only the active streaming message
// changes text on each server delta.
export const MarkdownText = memo(MarkdownTextImpl);
