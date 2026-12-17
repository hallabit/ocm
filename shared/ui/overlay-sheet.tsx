import { cn } from '@/shared/ui/cn';
import * as DialogPrimitive from '@rn-primitives/dialog';
import { DialogFrame } from '@/shared/ui/dialog-frame';
import { usePortalHost, useOverlayDismiss } from '@/shared/ui/portal';
import { Icon } from '@/shared/ui/icon';
import { Text } from '@/shared/ui/text';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { useInteractionBlock, type InteractionBlock } from '@/shared/ui/hooks/use-interaction-block';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';

import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ImpactFeedbackStyle, impactAsync, selectionAsync } from '@/shared/platform/haptics';

import { useDismissKeyboardOnOpen } from '@/shared/ui/hooks/use-dismiss-keyboard-on-open';
import { getLanguageDirection } from '@/shared/i18n/languages';
import { usePalette } from '@/shared/ui/theme/use-palette';
import { useSwipeDismiss } from '@/shared/ui/use-swipe-dismiss';

export function OverlaySheet({ visible, title, onClose, children, headerAction, testID, fitContent = false, fullScreen = false, scrollable = true, compact = false, expanded = false, onToggleExpanded, block, dismissible = true, dismissKeyboard = true }: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  headerAction?: ReactNode;
  testID?: string;
  fitContent?: boolean;
  fullScreen?: boolean;
  scrollable?: boolean;
  compact?: boolean;
  expanded?: boolean;
  onToggleExpanded?: () => void;
  block?: InteractionBlock;
  dismissible?: boolean;
  dismissKeyboard?: boolean;
}) {
  const portalHost = usePortalHost();
  const insets = useSafeAreaInsets();
  useInteractionBlock(visible, block);
  const { height } = useWindowDimensions();
  const { t, i18n } = useTranslation();
  const direction = getLanguageDirection(i18n.resolvedLanguage || i18n.language);
  const palette = usePalette();
  // Android back dismisses the open sheet instead of navigating the screen behind it.
  // Dismissal routes through `requestClose`, defined with the exit animation below.
  // A keyboard raised by the screen behind the sheet would cover it.
  useDismissKeyboardOnOpen(visible, dismissKeyboard);
  // A committed swipe already animates the sheet off-screen; acknowledge it with
  // a light tap and let the parent unmount immediately.
  const handleSwipeDismissed = useCallback(() => {
    void impactAsync(ImpactFeedbackStyle.Light).catch(() => undefined);
    onClose();
  }, [onClose]);
  const { pan, sheetStyle, backdropStyle, handleSheetLayout } = useSwipeDismiss({
    visible,
    enabled: dismissible,
    onDismiss: handleSwipeDismissed,
  });

  // Enter/exit choreography. `enter` drives both the sheet rise and the backdrop
  // fade so the sheet reads as one surface arriving, not two things popping in.
  // A swipe-dismiss keeps its own drag-out animation and skips this exit.
  const SHEET_ENTER_SLIDE = 72;
  const enter = useSharedValue(1);
  const [closing, setClosing] = useState(false);
  const enterStyle = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - enter.value) * SHEET_ENTER_SLIDE }] }), [enter]);
  const backdropFadeStyle = useAnimatedStyle(() => ({ opacity: enter.value }), [enter]);

  useEffect(() => {
    if (!visible) {
      setClosing(false);
      return;
    }
    enter.value = 0;
    enter.value = withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) });
    void selectionAsync().catch(() => undefined);
  }, [enter, visible]);

  const requestClose = useCallback(() => {
    if (!dismissible || closing) {
      onClose();
      return;
    }
    setClosing(true);
    enter.value = withTiming(0, { duration: 180, easing: Easing.in(Easing.quad) }, (finished) => {
      if (finished) runOnJS(onClose)();
    });
  }, [closing, dismissible, enter, onClose]);
  useOverlayDismiss(visible && dismissible, requestClose);

  if (!visible) {
    return null;
  }

  const topInset = 64 + insets.top;
  const paddingTop = fullScreen ? insets.top : compact && !expanded ? Math.max(topInset, height * 0.45) : topInset;
  // Compact headers keep the title centered; the trailing header-action slot is always rendered.
  const compactBalanceSlots = onToggleExpanded ? 1 : 0;

  const content = (
      <KeyboardAvoidingView behavior="padding" className={cn(stylesClasses.overlay)} style={[{ direction, paddingTop }]} testID={testID}>
        {dismissible ? <Animated.View style={[StyleSheet.absoluteFill, backdropFadeStyle]} pointerEvents={closing ? 'none' : 'auto'}>
          <Pressable accessibilityLabel={t('common:actions.closeWithName', { title })} onPress={requestClose} style={StyleSheet.absoluteFill}>
            <Animated.View style={[styles.backdrop, { backgroundColor: palette.backdrop }, backdropStyle]} />
          </Pressable>
        </Animated.View> : null}
        {/* rn-primitives' Dialog.Content claims every touch start to protect an
            Overlay parent. Our backdrop is a sibling, so that claim only steals
            Android drags from lists inside the sheet. */}
        <Animated.View style={[enterStyle, { flex: 1 }]} pointerEvents={closing ? 'none' : 'box-none'}>
        <DialogFrame asChild aria-describedby={undefined} onStartShouldSetResponder={() => false}><Animated.View
          testID={testID ? `${testID}-sheet` : undefined}
          accessibilityLabel={title}
          accessibilityViewIsModal
          onLayout={handleSheetLayout}
          style={[styles.sheet, fullScreen && { borderRadius: 0, borderWidth: 0 }, !fitContent && { flex: 1 }, { backgroundColor: palette.surface, borderColor: palette.border }, sheetStyle]}>
          <GestureDetector gesture={pan}>
            <Animated.View style={styles.dragZone}>
              {compact ? <View className={cn(stylesClasses.grabberWrap)}><View className={cn(stylesClasses.grabber, "bg-muted-foreground")} /></View> : null}
              <View className={cn(compact && stylesClasses.compactHeader)} style={[styles.header, { borderBottomColor: palette.border }]}>
                {compact ? (
                  <>
                    <View className={cn(stylesClasses.compactActions)}>
                      {dismissible ? <Pressable accessibilityRole="button" accessibilityLabel={t('common:actions.close')} onPress={requestClose} className={cn(stylesClasses.compactAction)}>
                        <Icon size={22} color={palette.muted} name={"close"}></Icon>
                      </Pressable> : <View className={cn(stylesClasses.compactAction)} />}
                      {Array.from({ length: compactBalanceSlots }, (_, index) => <View key={`balance-${index}`} className={cn(stylesClasses.compactAction)} />)}
                    </View>
                    <DialogPrimitive.Title asChild><Text className={cn(stylesClasses.compactTitle, "text-foreground")} variant="title">{title}</Text></DialogPrimitive.Title>
                    <View className={cn(stylesClasses.compactActions)}>
                      {onToggleExpanded ? <Pressable accessibilityRole="button" accessibilityLabel={t(expanded ? 'common:actions.collapseSheet' : 'common:actions.expandSheet')} accessibilityState={{ expanded }} onPress={onToggleExpanded} className={cn(stylesClasses.compactAction)}>
                        <Icon name={expanded ? 'arrow-collapse-vertical' : 'arrow-expand-vertical'} size={22} color={palette.muted} />
                      </Pressable> : null}
                      <View className={cn(stylesClasses.compactAction)}>{headerAction}</View>
                    </View>
                  </>
                ) : (
                  <>
                    <DialogPrimitive.Title asChild><Text className={cn("text-foreground")} variant="title">{title}</Text></DialogPrimitive.Title>
                    <View className={cn(stylesClasses.headerActions)}>
                      {headerAction}
                      {dismissible ? <Pressable accessibilityRole="button" onPress={requestClose} className={cn(stylesClasses.closeButton)}>
                        <Text className={cn("text-primary")}>{t('common:actions.close')}</Text>
                      </Pressable> : null}
                    </View>
                  </>
                )}
              </View>
            </Animated.View>
          </GestureDetector>
          {scrollable ? <ScrollView keyboardShouldPersistTaps="handled" style={fitContent ? styles.fitContentScroll : undefined} contentContainerStyle={[styles.content, compact && styles.compactContent, { paddingBottom: Math.max(insets.bottom, 24) }]}>
            {children}
          </ScrollView> : <View className={cn(stylesClasses.content, compact && stylesClasses.compactContent)} style={[{ ...(fitContent ? { flexShrink: 1 } : { flex: 1 }), minHeight: 0, paddingBottom: Math.max(insets.bottom, 24) }]}>{children}</View>}
        </Animated.View></DialogFrame>
        </Animated.View>
      </KeyboardAvoidingView>
  );
  return <DialogPrimitive.Root open={visible} onOpenChange={(open) => { if (!open) requestClose(); }}><DialogPrimitive.Portal hostName={portalHost}>
    <>{content}</>
  </DialogPrimitive.Portal></DialogPrimitive.Root>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  sheet: { flexShrink: 1, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, overflow: 'hidden' },
  dragZone: { flexShrink: 0 },
  header: { minHeight: 56, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingHorizontal: 16, borderBottomWidth: 1 },
  compactContent: { padding: 0, gap: 0 },
  fitContentScroll: { flexGrow: 0, flexShrink: 1 },
  content: { padding: 12, gap: 8 }
});

const stylesClasses = {
  "overlay": "absolute inset-0 justify-end",
  "grabberWrap": "h-6 items-center justify-center",
  "grabber": "w-9 h-1 rounded-[2px]",
  "compactHeader": "min-h-field px-2",
  "compactAction": "w-11 min-h-target items-center justify-center",
  "compactActions": "flex-row items-center",
  "compactTitle": "flex-1 text-center font-bold",
  "headerActions": "flex-row items-center gap-1.5",
  "closeButton": "min-h-target justify-center px-2",
  "content": "p-3 gap-2",
  "compactContent": "p-0 gap-0"
} as const;
