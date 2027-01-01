# UI patterns in the app

The patterns the app uses again and again, with the names designers and developers use for them, so they can be searched and asked for by name. Before building a new one, use the component listed here. Paths are under `src/`.

## Moving out of the way

| Pattern | What it does | In the app | Learn more |
|---|---|---|---|
| **Hide on scroll** (quick return, "enter always") | Bars slide away as you scroll down a list and come back as soon as you scroll up. | The Library's pills and filter rows: `components/LibraryBody.tsx`, `hooks/useHidingRows.ts`. | [Android app bars](https://developer.android.com/develop/ui/compose/components/app-bars) |
| **Collapsing header** (fold away) | Part of the top of a screen folds under the rest to give the content more room, by a swipe or a button. | Learn's action bar and Word Editor's Save row: `components/FoldAway.tsx`. Bars that give up their space: `components/PullDown.tsx`. | [Android app bars](https://developer.android.com/develop/ui/compose/components/app-bars) |
| **Glass header** (iPhone on iOS 26, and Android) | The header's buttons are Liquid Glass over the text; the plain rows under them slide away as it scrolls. Android has the same layout in solid bars, with no blur: it's slow there. Elsewhere the header is as before. | Read, Song and Words: `hooks/useGlassHeader.ts` and the pieces in `components/GlassHeader.tsx` (LYR-566). The Library: `hooks/useHidingRows.ts` (`glassTop`) and `components/LibraryHeader.tsx`, with the filters in the glass. The Word Editor's Wiktionary, Google and Save at the bottom: `components/GlassSourceBar.tsx`. Never put glass under `opacity: 0`, it doesn't come back: move it away. Never import `expo-glass-effect` itself: take `Glass` from `navigation/floatingTabBar.tsx`, and `OVER_TEXT_BARS` to know which bars a phone has. | [Apple materials](https://developer.apple.com/design/human-interface-guidelines/materials) |
| **Immersive mode** (focus mode) | Menus and bars hide so only the page is left. | The Read screen with its menus hidden: `screens/ReadScreen.tsx`, `store/useReadingFocus.ts`. | [Android immersive content](https://developer.android.com/design/ui/mobile/guides/layout-and-content/immersive-content) |

## Layers over the screen

| Pattern | What it does | In the app | Learn more |
|---|---|---|---|
| **Bottom sheet** | A panel that rises from the bottom, leaving the page in sight behind it. A *peeking* sheet shows its top and can be dragged up. | The tapped word's card in Learn and Read: `components/WordSheet.tsx`. Peek and drag: `components/PullUpSheet.tsx`. | [NN/g bottom sheets](https://www.nngroup.com/articles/bottom-sheet/) |
| **Action sheet** | A bottom sheet that is only a list of things to do with what you held. | Held lines, words and books: `components/ActionSheet.tsx`, `LineActionSheet.tsx`, `WordActionSheet.tsx`. | [NN/g contextual menus](https://www.nngroup.com/articles/contextual-menus-guidelines/) |
| **Modal dialog** | A card over a dimmed screen that you must answer or close first. | Every popup: `components/Dialog.tsx`. | [NN/g modal dialogs](https://www.nngroup.com/articles/modal-nonmodal-dialog/) |
| **Confirmation dialog** | Asks "are you sure?" before something that is hard to undo. | `components/ConfirmDialog.tsx`, e.g. deleting a book or song. | [NN/g confirmation dialogs](https://www.nngroup.com/articles/confirmation-dialog/) |
| **Popover and dropdown menu** | A small menu that opens right by the button you pressed. | `components/Popover.tsx`, `Dropdown.tsx`, `LanguageDropdown.tsx`. | [NN/g contextual menus](https://www.nngroup.com/articles/contextual-menus-guidelines/) |
| **Overflow menu** (⋮) | Buttons that don't fit go behind one ⋮ button. | Learn's header on a narrow pane: `components/HeaderMenu.tsx`. | [NN/g contextual menus](https://www.nngroup.com/articles/contextual-menus-guidelines/) |
| **Tooltip** and **coach bubble** | A few words that appear by an icon to say what it does. | Held icon buttons: `components/LearnActionBar.tsx`. Web hover: `components/SkillPercents.tsx`. | [NN/g UI glossary](https://www.nngroup.com/articles/ui-elements-glossary/) |

## Layout and navigation

| Pattern | What it does | In the app | Learn more |
|---|---|---|---|
| **List-detail** (master-detail, side panel) | On a wide screen the list stays on the left and the picked item opens on the right. On a phone it takes the whole screen. | Word Editor beside Words, Learn and Review history: `components/SidePanel.tsx`, `navigation/embeddedLookup.ts`. | [Android canonical layouts](https://developer.android.com/develop/ui/views/layout/canonical-layouts) |
| **Responsive (adaptive) layout** | The same screen rearranges itself for a phone or a wide window. | `hooks/useLayout.ts`, `navigation/layoutNav.ts`. | [Android common layouts](https://developer.android.com/design/ui/mobile/guides/layout-and-content/common-layouts) |
| **Resizable split view** | Drag the line between two panes to size them. | Learn's two panes: `hooks/useLearnSplit.ts`, `hooks/useResizeDrag.ts`. | [Android canonical layouts](https://developer.android.com/develop/ui/views/layout/canonical-layouts) |
| **Tab bar** and **navigation drawer** (sidebar) | The main places along the bottom or side, and a panel of extras that slides in from the edge. | `navigation/CustomTabBar.tsx`, `navigation/DrawerContent.tsx`. On a phone, You at the bar's right end opens the sidebar (LYR-609). | [NN/g mobile navigation](https://www.nngroup.com/articles/mobile-navigation-patterns/) |
| **Segmented control** (tab switch) | A row of pills where one is picked, switching what's below. | `components/TabSwitch.tsx`, `SourceSwitch.tsx`, `TabPane.tsx` for the content. | [Android segmented buttons](https://developer.android.com/develop/ui/compose/components/segmented-button) |
| **Filter chips** | Small pills that narrow a list. | `components/Chip.tsx`, `LanguageTabButtons.tsx`, `LibraryHeader.tsx`. | [Android components](https://developer.android.com/develop/ui/compose/components) |
| **Floating action button** (FAB) | A button that floats over the content for the main action. | `components/FabBubble.tsx` in the Editor and Web. | [Android components](https://developer.android.com/develop/ui/compose/components) |
| **Resume pill** | A small floating button or strip that takes you back to what you stepped away from. | `components/BackToQuizPill.tsx`, `BackToReviewStrip.tsx`. | No standard name; this one is ours. |
| **Progressive disclosure** (accordion, "show more") | Show the basics first, and the rest only when asked. | Word Editor's tabs, folded rows in `components/AlsoInSongs.tsx`, "more" rows in `ReviewGains.tsx`. | [NN/g progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/) |

## Gestures

| Pattern | What it does | In the app | Learn more |
|---|---|---|---|
| **Swipe actions** (swipe to delete) | Swiping a row sideways shows what you can do with it. | Saved word cards: `components/WordCard.tsx`. | [NN/g contextual swipe](https://www.nngroup.com/articles/contextual-swipe/) |
| **Hold to confirm** | A button works only when held until it fills, so a stray tap does nothing. | `components/HoldToDeleteButton.tsx`. | [NN/g confirmation dialogs](https://www.nngroup.com/articles/confirmation-dialog/) (the problem it solves) |
| **Long press** (context menu; right click on web) | Holding something opens its menu. | `components/HoldableRow.tsx`, `utils/webHold.ts` for words. | [NN/g contextual menus](https://www.nngroup.com/articles/contextual-menus-guidelines/) |
| **Swipe back** | A swipe from the left edge returns to the last screen. | `components/SwipeBack.tsx` (iPhone). | [NN/g mobile navigation](https://www.nngroup.com/articles/mobile-navigation-patterns/) |
| **Edge swipe** | A swipe left from the right edge opens the phone's sidebar, a slanted one too. | `navigation/sidebarGesture.ts`, `utils/sidebarSwipe.ts` (LYR-609). A new drag across words goes through `sidebarFirst`, or it takes that swipe on Android. | [Android navigation drawer](https://developer.android.com/develop/ui/views/layout/drawer-layout) |

## Waiting and feedback

| Pattern | What it does | In the app | Learn more |
|---|---|---|---|
| **Scroll hold** | Content swapped for shorter content leaves the scroll where it is. | The sidebar's Quick quiz: `components/KeptScrollView.tsx`, see [below](#swapping-content-without-a-scroll-jump). | [web.dev layout shift](https://web.dev/articles/cls) |
| **Skeleton screen** (shimmer) | Grey shapes where content will be, so the layout doesn't jump when it arrives. | `components/Bone.tsx`, e.g. Quick quiz and Meaning guess. | [NN/g skeleton screens](https://www.nngroup.com/articles/skeleton-screens/) |
| **Spinner** and **progress indicator** | Shows something is working, or how far along it is. | `components/TimedSpinner.tsx`, `BusyTouchable.tsx` (in a button), `LaunchLoading.tsx`, `ProgressRing.tsx`. | [NN/g skeletons, bars and spinners](https://www.nngroup.com/videos/skeleton-screens-vs-progress-bars-vs-spinners/) |
| **Stale-while-revalidate** (cached first) | Show what was saved last time at once, then swap in the new value. | Sidebar streaks and Word of the day: `components/SidebarStreaks.tsx`, `WordOfTheDay.tsx`. | [web.dev](https://web.dev/articles/stale-while-revalidate) |
| **Toast** (snackbar) with **Undo** | A short message at the bottom after an action, with a way to take it back, in place of asking first. | `components/Toast.tsx`, `RowUndoButton.tsx` (web table), `utils/pendingDelete.ts`. | [Material snackbars](https://material.io/components/snackbars) |
| **Empty state** | What a screen says when there is nothing to list, often with a button for the first step. | `components/EmptyState.tsx`. | [NN/g empty states](https://www.nngroup.com/articles/empty-state-interface-design/) |

## Motion

| Pattern | What it does | In the app | Learn more |
|---|---|---|---|
| **Enter and exit transitions** | Things slide, grow or fade in and out instead of popping. Every new panel or bar should. | `components/SidePanel.tsx`, `Collapse.tsx`, `AnimatedHeight.tsx`, `navigation/pullUp.tsx`, `hooks/useTabSlide.ts`. Two things sliding past each other: see [below](#sliding-without-a-flicker). | [Material motion](https://m1.material.io/motion/material-motion.html) |
| **Staggered reveal** | Pieces of a result come in one after another, to lead the eye. | Answered quizzes: `components/Reveal.tsx`. | [Material motion](https://m1.material.io/motion/material-motion.html) |
| **Marquee** | A line too long for its space scrolls slowly so it can be read in full. | `components/MarqueeRow.tsx`. | [Android text styling](https://developer.android.com/develop/ui/compose/text/style-text) |
| **Celebration** and **count up** (gamification) | A small animation and numbers that climb as you make progress. | `components/Celebration.tsx`, `CountUpText.tsx`, `SidebarStreaks.tsx` (streaks and goals). A new CEFR level: `LevelUpHost.tsx` (banner, or a staircase over the screen for the average) and `LevelUp.tsx` (Review done). | [NN/g animation in UX](https://www.nngroup.com/articles/animation-purpose-ux/) |

### Sliding without a flicker

What React draws (a view showing or hiding, its style) and what the phone's animation thread moves (`Animated` with the native driver, `setValue`, `start`) reach the screen on their own, in no fixed order. A view shown by one and put in place by the other is seen in the wrong place for a frame or two (LYR-584). So:

- **Start:** make a new value for each slide with `slideFrom(place)` (`components/SlidingView.tsx`), in the same render that shows the view. Never show it and then `setValue` its start. Things that move together share one value, or one can start a frame before the other. Start it with `slideTo`, which waits a frame: started at once, the old view can move before the new one has been drawn.
- **Middle:** put the content in a `SlidingView` with a kept `style`, not in an `Animated.View`. React knows only the place the slide started from, so drawing an `Animated.View` again puts it back there.
- **End:** hide the view first and leave it where it slid to. Move it back only once it's hidden, or give it a new value the next time it's shown.

`hooks/useTabSlide.ts` is the example for panes in one screen, `navigation/librarySlide.tsx` for whole screens. The emulator test `slides` films both ([emulator-test.md](emulator-test.md)).

### Swapping content without a scroll jump

A scroll view pulls its scroll back as soon as its content is too short for where it's scrolled to, and doesn't put it back when the content grows again. The sidebar jumped this way on the Quick quiz's Next word (LYR-658): the card was drawn without a question for a moment, and the new question, unanswered, is shorter than the answered one. So:

- **No state between:** work the new content out in the tap's own handler and set it there, not in an effect after a draw of `null` or a spinner. If it has to be waited for, keep the old content up meanwhile, or a `Bone` of the same size.
- **Hold the scroll:** if the new content can be shorter, the scroll view is a `components/KeptScrollView.tsx` and the handler calls `useHoldScroll()`'s function first. The room it keeps under the last item goes as it's scrolled out of sight.

`components/QuickQuiz.tsx` (`moveOn`) is the example; `.jest/keptScroll.test.ts` guards it. Word of the day keeps one height as it rotates for the same reason (LYR-560).

## Looking for more

[Mobbin](https://mobbin.com) has screenshots of real apps by pattern, and [Apple's Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/) cover iPhone habits.
