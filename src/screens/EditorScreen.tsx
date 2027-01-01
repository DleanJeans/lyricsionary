import React, { useState, useEffect, useRef, useCallback } from 'react';
import { shortcut } from '../utils/webShortcuts';
import { askExtensionToRead } from '../utils/extensionAutoRead';
import { keepsFormLanguages, namesForImport, versionForImport, type LyricsRequest } from '../utils/extensionImport';
import ConfirmDialog from '../components/ConfirmDialog';
import {
  ActivityIndicator,
  View,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  Platform,
} from 'react-native';
import { Text, TextInput as DialogInput } from '../components/Text';
import { translationNames } from '../utils/translationNames';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useStore } from '../store/useStore';
import { Colors, Radius, ui } from '../constants/theme';
import { findTranslationLanguageName, getLanguageNameFromCode, isRomanized, translationLanguagesFor } from '../constants/languages';
import { matchesSearch } from '../utils/search';
import { HAS_WEB_TAB, openWebPage } from '../utils/webTab';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { appBack } from '../utils/appBack';
import ScreenWrapper from '../components/ScreenWrapper';
import { useIsWide } from '../hooks/useLayout';
import { GOOGLE_SEARCH_URL, DEEPL_URL } from '../constants/urls';
import OriginalVersions from '../components/OriginalVersions';
import SiteIcon from '../components/SiteIcon';
import {
  hasNotificationPermission,
  requestNotificationPermission,
  getCurrentlyPlayingMedia,
} from '../services/mediaNotification';
import { useBackToQuit } from '../hooks/useBackToQuit';
import { ExtraOriginal, Translation } from '../types';
import FabBubble from '../components/FabBubble';
import SongMetadataHeader from '../components/SongMetadataHeader';
import { deduplicateLines, splitIntoChunks, deeplTabUrl, finishPastedTranslation, takeTitle } from '../utils/deeplTranslation';
import { deeplCode } from '../components/DeepLWorker';
import { pickedLearnFrom, useLearnFrom } from '../utils/learnFrom';
import { selectedFirst } from '../utils/selectedFirst';
import { lyricsSearchQuery, lyricsSearchUrl } from '../utils/lyricsSearchUrl';
import { hasExtensionDeepL, translateViaExtension } from '../utils/extensionDeepL';
import LyricsEditor from '../components/LyricsEditor';
import { normalizeApostrophes } from '../utils/normalizeApostrophes';
import EditorActionButtons from '../components/EditorActionButtons';
import Dialog, { DialogButtons, dialogStyles } from '../components/Dialog';
import LanguageSelect from '../components/LanguageSelect';
import EditorColumns from '../components/EditorColumns';
import { hasSongTitle } from '../utils/songTitle';
import { findSavedSong, pickTranslationLanguage } from '../utils/nowPlaying';
import { detectSongLanguages } from '../utils/detectSongLanguages';
import { sidewaysTouch } from '../utils/sidewaysTouch';


export default function EditorScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const isWide = useIsWide();
  useBackToQuit();

  const songs = useStore((s) => s.songs);
  const saveSong = useStore((s) => s.saveSong);
  const updateSong = useStore((s) => s.updateSong);
  const currentSongId = useStore((s) => s.currentSongId);
  const setCurrentSongId = useStore((s) => s.setCurrentSongId);
  const trackSongOpen = useStore((s) => s.trackSongOpen);
  const setWebUrl = useStore((s) => s.setWebUrl);
  const setScrapeTargetTab = useStore((s) => s.setScrapeTargetTab);
  const setMatchedSongs = useStore((s) => s.setMatchedSongs);
  const matchedSongsSearchQuery = useStore((s) => s.matchedSongsSearchQuery);
  const matchedSongsCount = useStore((s) => s.matchedSongsCount);
  const setDeeplLineMap = useStore((s) => s.setDeeplLineMap);
  const setDeeplTitle = useStore((s) => s.setDeeplTitle);
  const setDeeplChunks = useStore((s) => s.setDeeplChunks);
  const setDeeplFillLines = useStore((s) => s.setDeeplFillLines);
  const setDeeplCurrentChunk = useStore((s) => s.setDeeplCurrentChunk);
  const addDeeplTranslatedChunk = useStore((s) => s.addDeeplTranslatedChunk);
  const resetDeeplTranslation = useStore((s) => s.resetDeeplTranslation);
  const autoFetch = useStore((s) => s.autoFetch);
  const setAutoFetch = useStore((s) => s.setAutoFetch);
  const [learnFrom] = useLearnFrom();

  const paramSongId = route.params?.songId as string | undefined;
  const [editSongId, setEditSongId] = useState<string | undefined>(paramSongId);
  useEffect(() => {
    if (paramSongId !== undefined) setEditSongId(paramSongId);
  }, [paramSongId]);
  const editSong = editSongId ? songs.find((s) => s.id === editSongId) : null;
  const isEditMode = !!editSong;

  const [songName, setSongName] = useState('');
  const [artistName, setArtistName] = useState('');
  const [originalLyrics, setOriginalLyrics] = useState('');

  // The song open in Learn is loaded here too, unless this form holds edits or a new song being typed
  const hasUnsavedEditsRef = useRef(false);
  const emptyNewFormRef = useRef(true);
  useEffect(() => {
    if (!currentSongId || currentSongId === editSongId) return;
    if (hasUnsavedEditsRef.current || !emptyNewFormRef.current) return;
    if (!songs.some((s) => s.id === currentSongId)) return;
    setEditSongId(currentSongId);
    navigation.setParams({ songId: currentSongId });
  }, [currentSongId]);
  const [originalLanguages, setOriginalLanguages] = useState<string[]>([]);
  const [songSourceUrl, setSongSourceUrl] = useState('');
  const [translations, setTranslations] = useState<Translation[]>([]);
  const [activeTab, setActiveTab] = useState(0);
  // Other versions of the original, e.g. from another site; `version` is the one the Original tab shows (0 is the main one)
  const [extraOriginals, setExtraOriginals] = useState<ExtraOriginal[]>([]);
  const [version, setVersion] = useState(0);
  const [showSourceUrl, setShowSourceUrl] = useState(true);
  const [pendingSourceUrls, setPendingSourceUrls] = useState<Record<number, string>>({});
  const [pendingPageTitles, setPendingPageTitles] = useState<Record<number, string>>({});
  const [metadataOpen, setIsEditingMetadata] = useState(true);
  // The boxes stay open while there is nothing to show as a title: song, artist and languages all empty
  const isEditingMetadata = metadataOpen || !hasSongTitle(songName, artistName, originalLanguages);
  const [isShowingOriginal, setIsShowingOriginal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);


  const skipMatchingRef = useRef(false);

  // A line opened from Learn stays highlighted on every tab, so its translations are quick to find
  const [openedLine, setOpenedLine] = useState<{ songId: string; index: number; key: number; focus: boolean } | null>(null);
  useEffect(() => {
    const lineIndex = route.params?.lineIndex as number | undefined;
    if (lineIndex === undefined || !paramSongId) return;
    setOpenedLine({ songId: paramSongId, index: lineIndex, key: Date.now(), focus: true });
    // Held in Learn on a translation: open that language's tab
    const language = route.params?.translationLanguage as string | undefined;
    const tab = language ? (songs.find((x) => x.id === paramSongId)?.translations ?? []).findIndex((t) => t.language === language) + 1 : 0;
    setActiveTab(tab);
    navigation.setParams({ translationLanguage: undefined });
    // A translation tab shows the original line above its own
    setIsShowingOriginal(true);
    navigation.setParams({ lineIndex: undefined });
  }, [route.params?.lineIndex, route.params?.lineKey]);
  // The keyboard comes up for the line when it's opened, not again on each tab
  useEffect(() => {
    if (activeTab !== 0) setOpenedLine((line) => (line?.focus ? { ...line, focus: false } : line));
  }, [activeTab]);

  // Track original state for Reset button
  const [originalState, setOriginalState] = useState<{
    songName: string;
    artistName: string;
    originalLyrics: string;
    originalLanguages: string[];
    songSourceUrl: string;
    songSourceUrlTitle: string;
    translations: Translation[];
    extraOriginals: ExtraOriginal[];
  } | null>(null);

  useEffect(() => {
    if (editSong) {
      setSongName(editSong.songName);
      setArtistName(editSong.artistName);
      setOriginalLyrics(editSong.originalLyrics);
      setOriginalLanguages(editSong.originalLanguages ?? []);
      setSongSourceUrl(editSong.sourceUrl ?? '');
      setTranslations(editSong.translations.map((t) => ({ ...t })));
      setExtraOriginals((editSong.extraOriginals ?? []).map((e) => ({ ...e })));
      setVersion(0);
      setPendingSourceUrls({});
      const titles: Record<number, string> = {};
      if (editSong.sourceUrlTitle) titles[0] = editSong.sourceUrlTitle;
      editSong.translations.forEach((t, i) => {
        if (t.sourceUrlTitle) titles[i + 1] = t.sourceUrlTitle;
      });
      (editSong.extraOriginals ?? []).forEach((e, i) => {
        if (e.sourceUrlTitle) titles[-(i + 1)] = e.sourceUrlTitle;
      });
      setPendingPageTitles(titles);
      // Save original state for Reset functionality
      setOriginalState({
        songName: editSong.songName,
        artistName: editSong.artistName,
        originalLyrics: editSong.originalLyrics,
        originalLanguages: editSong.originalLanguages ?? [],
        songSourceUrl: editSong.sourceUrl ?? '',
        songSourceUrlTitle: editSong.sourceUrlTitle ?? '',
        translations: editSong.translations.map((t) => ({ ...t })),
        extraOriginals: (editSong.extraOriginals ?? []).map((e) => ({ ...e })),
      });
      // Set metadata to not editing when loading an existing song
      setIsEditingMetadata(false);
    } else {
      setOriginalState(null);
    }
  }, [editSong?.id]);

  useEffect(() => { setScrapeTargetTab(activeTab, translations[activeTab - 1]?.language); }, [activeTab, translations.length]);

  // Search for matching songs when song name or artist name changes
  useEffect(() => {
    if (isEditMode) {
      setMatchedSongs(null, 0);
      return;
    }

    if (skipMatchingRef.current) {
      skipMatchingRef.current = false;
      setMatchedSongs(null, 0);
      return;
    }

    const trimmedSongName = songName.trim();
    const trimmedArtistName = artistName.trim();

    if (!trimmedSongName && !trimmedArtistName) {
      setMatchedSongs(null, 0);
      return;
    }

    const searchQuery = trimmedSongName || trimmedArtistName;
    // Ignoring case and accents, like the Saved Songs search the button opens
    const matchedSongs = songs.filter((s) => {
      if (trimmedSongName && trimmedArtistName) {
        // If both are provided, match on both
        return matchesSearch(s.songName, trimmedSongName) && matchesSearch(s.artistName, trimmedArtistName);
      } else if (trimmedSongName) {
        // Match on song name
        return matchesSearch(s.songName, trimmedSongName);
      } else {
        // Match on artist name
        return matchesSearch(s.artistName, trimmedArtistName);
      }
    });

    setMatchedSongs(searchQuery, matchedSongs.length);
  }, [songName, artistName, isEditMode, songs]);

  // The search the extension is reading lyrics for, and a song it sent that would replace unsaved edits
  const lyricsRequestRef = useRef<LyricsRequest | null>(null);
  const replaceEditsRef = useRef(false);
  const [heldImport, setHeldImport] = useState<Record<string, unknown> | null>(null);

  // Handle all scraped data from Web screen in one effect to avoid param-clearing races
  useEffect(() => {
    const scraped = route.params?.scrapedLyrics as string | undefined;
    if (!scraped) return;
    const targetTab = (route.params?.scrapedTargetTab as number | undefined) ?? 0;
    const url = route.params?.scrapedSourceUrl as string | undefined;
    const title = route.params?.scrapedPageTitle as string | undefined;
    const languageCode = route.params?.scrapedLanguageCode as string | undefined;
    const fillLines = route.params?.scrapedFillLines as number[] | undefined;
    // A song sent from the browser extension fills the open song's version it was searched for, else starts a
    // new song. Names the page doesn't give may be kept, and the languages picked for it
    const imported = route.params?.scrapedNewSong as { songName: string; artistName: string } | undefined;
    const filledVersion = imported
      ? versionForImport(lyricsRequestRef.current, { songId: editSongId, lyrics: originalLyrics, extras: extraOriginals, hasTranslations: translations.length > 0 })
      : null;
    const newSong = filledVersion === null ? imported : undefined;
    let keptLanguages: string[] = [];
    if (newSong) {
      if (hasUnsavedEditsRef.current && !replaceEditsRef.current) {
        const params = route.params ?? {};
        const held = Object.fromEntries(Object.entries(params).filter(([key]) => key.startsWith('scraped')));
        setHeldImport(held);
        navigation.setParams(Object.fromEntries(Object.keys(held).map((key) => [key, undefined])));
        return;
      }
      const form = { songName, artistName, lyrics: originalLyrics };
      const names = namesForImport(newSong, form, title ?? '');
      if (keepsFormLanguages(newSong, form, title ?? '')) keptLanguages = originalLanguages;
      handleClear();
      setOriginalLanguages(keptLanguages);
      setSongName(names.songName);
      setArtistName(names.artistName);
    }
    if (imported) {
      lyricsRequestRef.current = null;
      replaceEditsRef.current = false;
    }
    const formVersion = newSong ? 0 : filledVersion ?? version;
    const formTranslations = newSong ? [] : translations;
    const formLanguages = newSong ? keptLanguages : originalLanguages;
    if (filledVersion !== null) setVersion(filledVersion);

    if (targetTab === 0 && formVersion > 0) {
      // Another version of the original: the page's lyrics go into it, with no language or translations
      setExtraOriginals((prev) => (formVersion > prev.length
        ? [...prev, { id: Date.now().toString(36), lyrics: scraped }]
        : prev.map((e, i) => (i === formVersion - 1 ? { ...e, lyrics: scraped } : e))));
    } else if (targetTab === 0) {
      setOriginalLyrics(scraped);
      // Auto-fill language only for original lyrics (tab 0) and when language is detected
      const languageName = languageCode ? getLanguageNameFromCode(languageCode) : null;
      if (imported && formLanguages.length) {
        // Languages picked by hand stay as they are
      } else if (languageName) {
        if (!formLanguages.includes(languageName)) {
          setOriginalLanguages((prev) => {
            // Only add if not already present
            if (prev.includes(languageName)) return prev;
            return [...prev, languageName];
          });
        }
      } else if ((newSong || !isEditMode) && !formLanguages.length) {
        // A new song whose page didn't say: detected from the saved words
        const detected = detectSongLanguages(scraped, useStore.getState().words);
        if (detected.length) setOriginalLanguages((prev) => (prev.length ? prev : detected));
      }
    } else if (fillLines?.length) {
      // Only the selected lines were translated: they go into their lines and the rest stay as they were
      const translated = scraped.split('\n');
      setTranslations((prev) => {
        const updated = [...prev];
        const current = updated[targetTab - 1];
        if (!current) return prev;
        const lines = current.lyrics.split('\n');
        const total = originalLyrics.split('\n').length;
        while (lines.length < total) lines.push('');
        fillLines.forEach((lineIndex, k) => {
          if (translated[k] !== undefined) lines[lineIndex] = translated[k];
        });
        updated[targetTab - 1] = { ...current, lyrics: lines.join('\n') };
        return updated;
      });
    } else {
      setTranslations((prev) => {
        const updated = [...prev];
        if (updated[targetTab - 1]) updated[targetTab - 1] = { ...updated[targetTab - 1], lyrics: scraped };
        return updated;
      });
    }
    if (fillLines?.length) {
      setActiveTab(targetTab);
      navigation.setParams({ scrapedLyrics: undefined, scrapedSourceUrl: undefined, scrapedPageTitle: undefined, scrapedTargetTab: undefined, scrapedFillLines: undefined });
      return;
    }
    const sourceKey = targetTab === 0 ? -formVersion : targetTab;
    if (url) setPendingSourceUrls((prev) => ({ ...prev, [sourceKey]: url }));
    if (title !== undefined) setPendingPageTitles((prev) => ({ ...prev, [sourceKey]: title }));

    // Translations that came with the original (LyricsTranslate, Musixmatch, Letras, Genius's other versions) fill in
    // their languages' tabs, adding them if needed
    const scrapedTranslations = ((route.params?.scrapedTranslations ?? []) as { language: string; lyrics: string; url?: string; title?: string }[])
      .map((t) => ({ ...t, language: findTranslationLanguageName(t.language ?? '') }))
      .filter((t): t is typeof t & { language: string } => targetTab === 0 && formVersion === 0 && !!t.lyrics && !!t.language)
      // Into the open song, only where there is no translation yet
      .filter((t) => filledVersion === null || !translations.some((own) => own.language === t.language && own.lyrics.trim()));
    if (scrapedTranslations.length) {
      const languages = formTranslations.map((t) => t.language);
      scrapedTranslations.forEach((t) => {
        if (!languages.includes(t.language)) languages.push(t.language);
        const translationTab = languages.indexOf(t.language) + 1;
        const sourceUrl = t.url || url;
        if (sourceUrl) setPendingSourceUrls((prev) => ({ ...prev, [translationTab]: sourceUrl }));
        const pageTitle = t.title ?? title;
        if (pageTitle !== undefined) setPendingPageTitles((prev) => ({ ...prev, [translationTab]: pageTitle }));
      });
      setTranslations((prev) => {
        let updated = [...prev];
        scrapedTranslations.forEach(({ language, lyrics }) => {
          const index = updated.findIndex((t) => t.language === language);
          updated = index < 0
            ? [...updated, { language, lyrics }]
            : updated.map((t, i) => (i === index ? { ...t, lyrics } : t));
        });
        return updated;
      });
    }
    setActiveTab(targetTab);
    if (url) setShowSourceUrl(true);

    // Advance the automatic flow: lyrics -> translation -> done
    const { autoFetch: currentAutoFetch } = useStore.getState();
    if (currentAutoFetch?.step === 'lyrics' && targetTab === 0) {
      // Done already when the page had the translation too
      setAutoFetch(scrapedTranslations.length ? null : { ...currentAutoFetch, step: 'translation' });
    } else if (currentAutoFetch?.step === 'translating' && targetTab > 0) {
      setAutoFetch(null);
      // The song was saved when its lyrics came in: fill the translation into it
      const saved = editSongId ? useStore.getState().songs.find((s) => s.id === editSongId) : undefined;
      if (saved?.translations[targetTab - 1]) {
        const filled = saved.translations.map((t, i) => (i === targetTab - 1
          ? { ...t, lyrics: normalizeApostrophes(scraped), ...(route.params?.scrapedTitle && !t.title ? { title: route.params.scrapedTitle as string } : {}), ...(url ? { sourceUrl: url, sourceUrlTitle: title || undefined } : {}) }
          : t));
        void updateSong(saved.id, { translations: filled });
        setOriginalState((prev) => (prev ? { ...prev, translations: filled.map((t) => ({ ...t })) } : prev));
      }
    }
    navigation.setParams({ scrapedLyrics: undefined, scrapedSourceUrl: undefined, scrapedPageTitle: undefined, scrapedTargetTab: undefined, scrapedLanguageCode: undefined, scrapedTranslations: undefined, scrapedNewSong: undefined });
  }, [route.params?.scrapedLyrics, route.params?.scrapedNewSong]);

  // The song's title as DeepL translated it: a whole song's translation keeps a title already there, one asked for on its own replaces it
  useEffect(() => {
    const title = route.params?.scrapedTitle as string | undefined;
    if (!title) return;
    const tab = (route.params?.scrapedTargetTab ?? 0) as number;
    const only = !!route.params?.scrapedTitleOnly;
    setTranslations((prev) => prev.map((t, i) => (i === tab - 1 && (only || !t.title?.trim()) ? { ...t, title } : t)));
    if (only) setActiveTab(tab);
    navigation.setParams({ scrapedTitle: undefined, scrapedTitleOnly: undefined, ...(only ? { scrapedTargetTab: undefined } : {}) });
  }, [route.params?.scrapedTitle]);

  // Web reads a page's lyrics in on its own only into a tab that's still empty
  const setEditorFilledTabs = useStore((s) => s.setEditorFilledTabs);
  const filledTabsKey = [version > 0 ? extraOriginals[version - 1]?.lyrics ?? '' : originalLyrics, ...translations.map((t) => t.lyrics)]
    .flatMap((lyrics, tab) => (lyrics.trim() ? [tab] : []))
    .join(',');
  useEffect(() => {
    setEditorFilledTabs(filledTabsKey ? filledTabsKey.split(',').map(Number) : []);
  }, [filledTabsKey]);

  const allEmpty = !songName && !artistName && !originalLyrics && translations.every((t) => !t.lyrics);
  const searchDisabled = !songName.trim() && !artistName.trim();

  // Check if current state differs from original (for Reset button)
  emptyNewFormRef.current = isEditMode || (!songName.trim() && !artistName.trim() && !originalLyrics.trim() && translations.length === 0);
  const hasChanges = originalState ? (
    songName !== originalState.songName ||
    artistName !== originalState.artistName ||
    originalLyrics !== originalState.originalLyrics ||
    JSON.stringify(originalLanguages) !== JSON.stringify(originalState.originalLanguages) ||
    songSourceUrl !== originalState.songSourceUrl ||
    (pendingPageTitles[0] ?? '') !== originalState.songSourceUrlTitle ||
    JSON.stringify(translations) !== JSON.stringify(originalState.translations) ||
    JSON.stringify(extraOriginals) !== JSON.stringify(originalState.extraOriginals)
  ) : false;
  // A new song counts once it has lyrics or translations: names alone go with the lyrics searched for
  const hasUnsavedNewSong = !editSongId && [originalLyrics, ...translations.map((t) => t.lyrics), ...extraOriginals.map((e) => e.lyrics)].some((text) => !!text.trim());
  hasUnsavedEditsRef.current = hasChanges || hasUnsavedNewSong;

  const currentLyrics = activeTab === 0
    ? (version > 0 ? extraOriginals[version - 1]?.lyrics ?? '' : originalLyrics)
    : translations[activeTab - 1]?.lyrics ?? '';
  const setColumnLyrics = (column: number, text: string) => {
    if (column === 0 && version > 0) {
      setExtraOriginals((prev) => prev.map((e, i) => (i === version - 1 ? { ...e, lyrics: text } : e)));
    } else if (column === 0) {
      setOriginalLyrics(text);
    } else {
      setTranslations((prev) => prev.map((t, i) => (i === column - 1 ? { ...t, lyrics: text } : t)));
    }
  };
  const setCurrentLyrics = (text: string) => setColumnLyrics(activeTab, text);

  // Pending links are kept by tab; an extra original's by minus its number
  const sourceKey = activeTab === 0 ? -version : activeTab;
  const currentSourceUrl = pendingSourceUrls[sourceKey] ?? (activeTab === 0
    ? (version > 0 ? extraOriginals[version - 1]?.sourceUrl ?? '' : songSourceUrl)
    : translations[activeTab - 1]?.sourceUrl ?? '');
  const pageTitle = pendingPageTitles[sourceKey] ?? '';

  const handlePaste = async () => {
    const text = await Clipboard.getStringAsync();
    if (text) setCurrentLyrics(text);
  };

  type ResolvedSourceData = {
    sourceUrl: string | undefined;
    sourceUrlTitle: string | undefined;
    translations: Translation[];
    extraOriginals: ExtraOriginal[];
  };

  // #region Save Logic
  const handleSave = async () => {
    if (!songName.trim()) {
      Alert.alert('Missing Info', 'Please enter a song name.');
      return;
    }
    setIsSaving(true);
    // Defer the actual save work to allow loading indicator to render immediately
    setTimeout(() => {
      void (async () => {
        try {
          const resolved = resolveSourceUrls();
          if (isEditMode && editSong) {
            await handleUpdatingSavedSong(resolved);
          } else {
            await handleSavingNewSong(resolved);
          }
        } catch (error) {
          console.error('Failed to save song:', error);
          Alert.alert('Save Failed', 'The song could not be saved. Please try again.');
        } finally {
          setIsSaving(false);
        }
      })();
    }, 0);
  };

  const resolveSourceUrls = (): ResolvedSourceData => {
    const sourceUrl = (pendingSourceUrls[0] ?? songSourceUrl).trim() || undefined;
    const sourceUrlTitle = sourceUrl ? (pendingPageTitles[0] || undefined) : undefined;
    const resolvedTranslations = translations.map((t, i) => {
      const hasPendingUrl = pendingSourceUrls[i + 1] !== undefined;
      return {
        ...t,
        sourceUrl: hasPendingUrl ? pendingSourceUrls[i + 1] : t.sourceUrl,
        sourceUrlTitle: hasPendingUrl ? (pendingPageTitles[i + 1] || undefined) : t.sourceUrlTitle,
      };
    });
    const resolvedExtras = extraOriginals
      .filter((e) => e.lyrics.trim())
      .map((e) => {
        const index = extraOriginals.indexOf(e);
        const pending = pendingSourceUrls[-(index + 1)];
        return {
          ...e,
          lyrics: normalizeApostrophes(e.lyrics),
          sourceUrl: pending !== undefined ? pending.trim() || undefined : e.sourceUrl,
          sourceUrlTitle: pending !== undefined ? pendingPageTitles[-(index + 1)] || undefined : e.sourceUrlTitle,
        };
      });
    return { sourceUrl, sourceUrlTitle, translations: resolvedTranslations, extraOriginals: resolvedExtras };
  };

  const handleUpdatingSavedSong = async (resolved: ResolvedSourceData) => {
    if (!editSong) return;

    // Normalize apostrophes in lyrics before saving
    const normalizedOriginalLyrics = normalizeApostrophes(originalLyrics);
    const normalizedTranslations = resolved.translations.map((t) => ({
      ...t,
      lyrics: normalizeApostrophes(t.lyrics),
    }));

    await updateSong(editSong.id, {
      songName: songName.trim(),
      artistName: artistName.trim(),
      originalLyrics: normalizedOriginalLyrics,
      originalLanguages,
      sourceUrl: resolved.sourceUrl,
      sourceUrlTitle: resolved.sourceUrlTitle,
      translations: normalizedTranslations,
      extraOriginals: resolved.extraOriginals.length ? resolved.extraOriginals : undefined,
      learnOriginalId: resolved.extraOriginals.some((e) => e.id === editSong.learnOriginalId) ? editSong.learnOriginalId : undefined,
    });
    setCurrentSongId(editSong.id);

    // Update the editor state with normalized lyrics
    setOriginalLyrics(normalizedOriginalLyrics);
    setTranslations(normalizedTranslations);
    setExtraOriginals(resolved.extraOriginals);
    if (version > resolved.extraOriginals.length) setVersion(0);

    setOriginalState({
      songName: songName.trim(),
      artistName: artistName.trim(),
      originalLyrics: normalizedOriginalLyrics,
      originalLanguages: [...originalLanguages],
      songSourceUrl: resolved.sourceUrl ?? '',
      songSourceUrlTitle: resolved.sourceUrlTitle ?? '',
      translations: normalizedTranslations.map((t) => ({ ...t })),
      extraOriginals: resolved.extraOriginals.map((e) => ({ ...e })),
    });
    setPendingSourceUrls({});
    const titles: Record<number, string> = {};
    if (resolved.sourceUrlTitle) titles[0] = resolved.sourceUrlTitle;
    normalizedTranslations.forEach((t, i) => {
      if (t.sourceUrlTitle) titles[i + 1] = t.sourceUrlTitle;
    });
    resolved.extraOriginals.forEach((e, i) => {
      if (e.sourceUrlTitle) titles[-(i + 1)] = e.sourceUrlTitle;
    });
    setPendingPageTitles(titles);
  };

  const handleSavingNewSong = async (resolved: ResolvedSourceData) => {
    skipMatchingRef.current = true;

    // Normalize apostrophes in lyrics before saving
    const normalizedOriginalLyrics = normalizeApostrophes(originalLyrics);
    const normalizedTranslations = resolved.translations.map((t) => ({
      ...t,
      lyrics: normalizeApostrophes(t.lyrics),
    }));

    const song = await saveSong(songName.trim(), artistName.trim(), normalizedOriginalLyrics, originalLanguages, normalizedTranslations, resolved.sourceUrl, resolved.sourceUrlTitle);
    if (resolved.extraOriginals.length) await updateSong(song.id, { extraOriginals: resolved.extraOriginals });
    setCurrentSongId(song.id);
    setEditSongId(song.id);
    navigation.setParams({ songId: song.id });
    navigation.navigate('Learn');
    setIsEditingMetadata(false);
  };
  // #endregion

  const handleClear = () => {
    lyricsRequestRef.current = null;
    setSongName('');
    setArtistName('');
    setOriginalLyrics('');
    setOriginalLanguages([]);
    setSongSourceUrl('');
    setTranslations([]);
    setExtraOriginals([]);
    setVersion(0);
    setActiveTab(0);
    setPendingSourceUrls({});
    setPendingPageTitles({});
    setEditSongId(undefined);
    navigation.setParams({ songId: undefined });
    setIsEditingMetadata(true);
    setAutoFetch(null);
  };

  const handleReset = () => {
    if (originalState) {
      setSongName(originalState.songName);
      setArtistName(originalState.artistName);
      setOriginalLyrics(originalState.originalLyrics);
      setOriginalLanguages([...originalState.originalLanguages]);
      setSongSourceUrl(originalState.songSourceUrl);
      setTranslations(originalState.translations.map((t) => ({ ...t })));
      setExtraOriginals(originalState.extraOriginals.map((e) => ({ ...e })));
      setVersion(0);
      setActiveTab(0);
      setPendingSourceUrls({});
      setPendingPageTitles(
        Object.fromEntries([
          ...(originalState.songSourceUrlTitle ? [[0, originalState.songSourceUrlTitle]] : []),
          ...originalState.extraOriginals.flatMap((e, i) => (e.sourceUrlTitle ? [[-(i + 1), e.sourceUrlTitle]] : [])),
        ])
      );
    }
  };

  const handleNew = () => {
    handleClear();
  };

  const handleBack = () => {
    if (currentSongId) {
      setEditSongId(currentSongId);
      navigation.setParams({ songId: currentSongId });
      setIsEditingMetadata(false);
    }
  };

  // An iPhone's swipe back does what the arrow does (Android's Back stays "press again to exit" here)
  const backRef = useRef<() => boolean>(() => false);
  backRef.current = () => {
    if (isEditMode || !currentSongId) return false;
    handleBack();
    return true;
  };
  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'ios') return;
    const sub = appBack.addEventListener('hardwareBackPress', () => backRef.current());
    return () => sub.remove();
  }, []));

  const handleGoogleSearch = () => {
    const romanizedTab = isRomanized(translations[activeTab - 1]?.language ?? '');
    const query = lyricsSearchQuery(songName, artistName, romanizedTab);
    // On web a plain Google search opens in a new browser tab, where the importer extension reads the lyrics.
    // By itself only for the original, into the version shown
    const url = lyricsSearchUrl(query, !HAS_WEB_TAB);
    if (!HAS_WEB_TAB && activeTab === 0) {
      lyricsRequestRef.current = { songId: editSongId, extraId: version > 0 ? extraOriginals[version - 1]?.id : undefined };
      askExtensionToRead(url);
    }
    openWebPage(navigation, url, setWebUrl);
  };

  // Picking some lines of the original to translate with DeepL into the open translation tab
  const [selectMode, setSelectMode] = useState(false);
  const [selectedLines, setSelectedLines] = useState<Set<number>>(new Set());
  const originalLineList = originalLyrics.split('\n');
  const translationLineList = (translations[activeTab - 1]?.lyrics ?? '').split('\n');
  useEffect(() => {
    setSelectMode(false);
    setSelectedLines(new Set());
  }, [activeTab, editSongId]);
  const toggleLine = (index: number) => setSelectedLines((prev) => {
    const next = new Set(prev);
    if (next.has(index)) next.delete(index); else next.add(index);
    return next;
  });
  // Lines with something to translate: the original has text
  const translatable = (i: number) => !!originalLineList[i]?.trim();
  const selectEmpty = () => setSelectedLines(new Set(
    originalLineList.map((_, i) => i).filter((i) => translatable(i) && !translationLineList[i]?.trim())));
  const selectAll = () => setSelectedLines(new Set(originalLineList.map((_, i) => i).filter(translatable)));
  const translateSelected = () => {
    const indices = [...selectedLines].filter(translatable).sort((a, b) => a - b);
    if (indices.length === 0) {
      Alert.alert('Nothing to translate', 'The selected lines are blank in the original.');
      return;
    }
    resetDeeplTranslation();
    // Same dedupe and chunking as the whole song, over just these lines
    const { deduplicated, lineMap } = deduplicateLines(indices.map((i) => originalLineList[i]).join('\n'));
    const chunks = splitIntoChunks(deduplicated);
    setDeeplChunks(chunks);
    setDeeplLineMap(lineMap);
    setDeeplFillLines(indices);
    setDeeplTitle(null);
    setSelectMode(false);
    setSelectedLines(new Set());
    sendToDeepL(chunks);
  };

  const handleGetTranslation = () => {
    if (activeTab === 0 || !originalLyrics) return; // Only works for translation tabs
    startTranslation(originalLyrics);
  };

  const startTranslation = (originalLyrics: string) => {
    // Reset any previous translation state
    resetDeeplTranslation();

    // The title goes as a first line, and is parted from the lyrics again when they come back
    const title = songName.trim();
    // Deduplicate lines to fit within DeepL's 1500 character limit
    const { deduplicated, lineMap } = deduplicateLines(title ? `${title}\n${originalLyrics}` : originalLyrics);

    // Split deduplicated text into chunks if it exceeds the limit
    const chunks = splitIntoChunks(deduplicated);

    // Store the chunks and line map in the store
    setDeeplChunks(chunks);
    setDeeplLineMap(lineMap);
    setDeeplTitle(title ? 'first' : null);

    sendToDeepL(chunks);
  };

  const translateTitle = (tab: number) => {
    const title = songName.trim();
    if (!title) return;
    resetDeeplTranslation();
    setActiveTab(tab);
    setDeeplChunks([title]);
    setDeeplTitle('only');
    sendToDeepL([title], tab);
  };

  // The phone pastes into DeepL in the Web screen. DeepL can't load inside the web app, so there
  // it opens in a new tab with the text in the link, and the translation is pasted back from there
  const deeplUrlFor = (text: string, tab = activeTab) =>
    deeplTabUrl(DEEPL_URL, deeplCode(originalLanguages[0] ?? ''), deeplCode(translations[tab - 1]?.language ?? '') ?? 'en', text);
  const openDeeplTab = (text: string, tab = activeTab) => window.open(deeplUrlFor(text, tab), '_blank');
  /** What the Editor is handed once DeepL's last part is back */
  const deeplResult = (parts: string[], tab: number) => {
    const { deeplLineMap, deeplFillLines, deeplTitle } = useStore.getState();
    const { title, lyrics } = takeTitle(finishPastedTranslation(parts, deeplLineMap), deeplTitle);
    resetDeeplTranslation();
    navigation.setParams({
      scrapedTargetTab: tab,
      ...(title ? { scrapedTitle: title, scrapedTitleOnly: deeplTitle === 'only' } : {}),
      ...(lyrics === undefined ? {} : {
        scrapedLyrics: lyrics,
        ...(deeplFillLines ? { scrapedFillLines: deeplFillLines } : { scrapedSourceUrl: DEEPL_URL }),
      }),
    });
  };
  // With the browser extension, DeepL runs in a background tab and the translation comes back on its own.
  // A run is dropped when the bar is closed or another starts
  const [deeplViaExtension, setDeeplViaExtension] = useState(false);
  const deeplRun = useRef(0);
  const translateViaDeepLExtension = async (chunks: string[], tab: number) => {
    const run = ++deeplRun.current;
    setDeeplViaExtension(true);
    setDeeplPasteError('');
    for (let i = 0; i < chunks.length; i++) {
      setDeeplCurrentChunk(i);
      const text = await translateViaExtension({ url: deeplUrlFor(chunks[i], tab), text: chunks[i] });
      if (run !== deeplRun.current) return;
      if (!text) {
        // No answer in time: this part is translated by hand in a DeepL tab, as without the extension
        setDeeplViaExtension(false);
        setDeeplPasteError(text === null ? '' : 'DeepL didn\'t answer in the background. Translate this part in a DeepL tab instead.');
        return;
      }
      if (i < chunks.length - 1) {
        addDeeplTranslatedChunk(text);
        continue;
      }
      const done = useStore.getState().deeplTranslatedChunks;
      setDeeplViaExtension(false);
      deeplResult([...done, text], tab);
    }
  };
  const closeDeeplBar = () => {
    deeplRun.current++;
    setDeeplViaExtension(false);
    resetDeeplTranslation();
  };
  const sendToDeepL = (chunks: string[], tab = activeTab) => {
    if (Platform.OS === 'web') {
      if (hasExtensionDeepL()) void translateViaDeepLExtension(chunks, tab);
      else openDeeplTab(chunks[0], tab);
      return;
    }
    setWebUrl(DEEPL_URL);
    navigation.navigate('Web', { pasteIntoDeepL: chunks[0] });
  };
  const deeplChunks = useStore((s) => s.deeplChunks);
  const deeplCurrentChunk = useStore((s) => s.deeplCurrentChunk);
  const deeplTranslatedChunks = useStore((s) => s.deeplTranslatedChunks);
  const [deeplPasteError, setDeeplPasteError] = useState('');
  const pasteDeeplTranslation = async () => {
    if (!deeplChunks) return;
    let text = '';
    try {
      text = await navigator.clipboard.readText();
    } catch {
      setDeeplPasteError('The browser blocked reading the clipboard. Allow it for this site, then try again.');
      return;
    }
    if (!text.trim()) {
      setDeeplPasteError('The clipboard is empty. Click DeepL\'s copy button first.');
      return;
    }
    setDeeplPasteError('');
    const done = [...deeplTranslatedChunks, text];
    const next = deeplCurrentChunk + 1;
    if (next < deeplChunks.length) {
      addDeeplTranslatedChunk(text);
      setDeeplCurrentChunk(next);
      openDeeplTab(deeplChunks[next]);
      return;
    }
    deeplResult(done, activeTab);
  };
  const deeplBar = Platform.OS === 'web' && deeplChunks ? (
    deeplViaExtension ? (
      <View style={styles.deeplBar}>
        <ActivityIndicator size="small" color={Colors.primary} />
        <Text style={[styles.deeplBarText, { flex: 1 }]}>
          {deeplChunks.length > 1 ? `Part ${deeplCurrentChunk + 1} of ${deeplChunks.length}: ` : ''}
          DeepL is translating in a background tab…
        </Text>
        <TouchableOpacity onPress={closeDeeplBar} accessibilityRole="button" accessibilityLabel="Stop translating">
          <Ionicons name="close" size={20} color={Colors.textSecondary} />
        </TouchableOpacity>
      </View>
    ) : (
      <View style={styles.deeplBar}>
        <Ionicons name="language" size={18} color={Colors.primary} />
        <View style={{ flex: 1 }}>
          <Text style={styles.deeplBarText}>
            {deeplChunks.length > 1 ? `Part ${deeplCurrentChunk + 1} of ${deeplChunks.length}: ` : ''}
            Translate in the DeepL tab, click its copy button, then paste here.
          </Text>
          {!!deeplPasteError && <Text style={styles.deeplBarError}>{deeplPasteError}</Text>}
        </View>
        <TouchableOpacity style={styles.deeplBarButton} onPress={() => openDeeplTab(deeplChunks[deeplCurrentChunk])}>
          <Text style={styles.deeplBarButtonText}>Open DeepL</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.deeplBarButton, styles.deeplBarPrimary]} onPress={pasteDeeplTranslation}>
          <Ionicons name="clipboard-outline" size={16} color={Colors.white} />
          <Text style={[styles.deeplBarButtonText, { color: Colors.white }]}>Paste translation</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={closeDeeplBar}>
          <Ionicons name="close" size={20} color={Colors.textSecondary} />
        </TouchableOpacity>
      </View>
    )
  ) : null;

  // The Library's "Type or paste lyrics" opens a blank form, unless one holds edits (LYR-494)
  useEffect(() => {
    if (!route.params?.blankKey) return;
    navigation.setParams({ blankKey: undefined });
    if (!hasUnsavedEditsRef.current) handleClear();
  }, [route.params?.blankKey]);

  // Start the automatic flow from the now playing notification: search Google for lyrics
  useEffect(() => {
    const request = route.params?.autoFetchSong as { songName: string; artistName: string } | undefined;
    if (!request) return;
    navigation.setParams({ autoFetchSong: undefined });
    handleClear();
    setSongName(request.songName);
    setArtistName(request.artistName);
    setScrapeTargetTab(0);
    setAutoFetch({ songName: request.songName, artistName: request.artistName, step: 'lyrics' });
    const url = lyricsSearchUrl(`${request.songName} ${request.artistName} lyrics`, !HAS_WEB_TAB);
    // On web the extension reads the lyrics in the new tab by itself
    if (!HAS_WEB_TAB) askExtensionToRead(url);
    openWebPage(navigation, url, setWebUrl);
  }, [route.params?.autoFetchSong]);

  const pickedFrom = pickedLearnFrom(originalLanguages[0], learnFrom);
  // Once lyrics arrive, save the song right away so it can be opened in Learn, then add a translation tab
  // and send the lyrics to DeepL. The translation is saved into the song when it comes back
  useEffect(() => {
    if (autoFetch?.step !== 'translation' || !originalLyrics) return;
    const language = pickTranslationLanguage(songs, originalLanguages, pickedFrom);
    const existingIndex = language ? translations.findIndex((t) => t.language === language) : -1;
    const tab = (existingIndex >= 0 ? existingIndex : translations.length) + 1;
    const withTab = language && existingIndex < 0 ? [...translations, { language, lyrics: '' }] : translations;
    if (language && existingIndex < 0) {
      setTranslations(withTab);
    }
    // Saved with the empty translation tab, so Learn already has its language selected when the translation fills in
    if (!editSongId) {
      const sourceUrl = (pendingSourceUrls[0] ?? songSourceUrl).trim() || undefined;
      const sourceUrlTitle = sourceUrl ? (pendingPageTitles[0] || undefined) : undefined;
      skipMatchingRef.current = true;
      void saveSong(
        songName.trim(),
        artistName.trim(),
        normalizeApostrophes(originalLyrics),
        originalLanguages,
        withTab.map((t, i) => ({
          ...t,
          lyrics: normalizeApostrophes(t.lyrics),
          sourceUrl: pendingSourceUrls[i + 1] ?? t.sourceUrl,
          sourceUrlTitle: pendingSourceUrls[i + 1] !== undefined ? (pendingPageTitles[i + 1] || undefined) : t.sourceUrlTitle,
        })),
        sourceUrl,
        sourceUrlTitle,
      ).then((song) => {
        setEditSongId(song.id);
        navigation.setParams({ songId: song.id });
        const current = useStore.getState().autoFetch;
        if (current) setAutoFetch({ ...current, songId: song.id });
        // DeepL keeps running in the Web screen while the song opens in Learn
        navigation.navigate('Learn', { songId: song.id });
      });
    }
    if (!language) {
      setAutoFetch(null);
      return;
    }
    setActiveTab(tab);
    setScrapeTargetTab(tab);
    setAutoFetch({ ...autoFetch, step: 'translating' });
    startTranslation(originalLyrics);
  }, [autoFetch?.step, originalLyrics]);

  const tabNames = translationNames(translations.map((t, i) => ({ ...t, sourceUrl: pendingSourceUrls[i + 1] ?? t.sourceUrl })));
  const [renameTab, setRenameTab] = useState<number | null>(null);
  const [renameText, setRenameText] = useState('');
  const saveRename = () => {
    if (renameTab === null) return;
    const label = renameText.trim() || undefined;
    setTranslations((prev) => prev.map((t, i) => (i === renameTab - 1 ? { ...t, label } : t)));
    setRenameTab(null);
  };

  // Add translation starts on the language the song's is learned from, at the top of the list
  const addChoices = selectedFirst(translationLanguagesFor(originalLanguages), pickedFrom ? [pickedFrom] : []);
  const handleAddTranslation = (language: string) => {
    // A second translation in a language is fine, to compare translations from different sites
    setTranslations([...translations, { language, lyrics: '' }]);
    setActiveTab(translations.length + 1);
  };

  const handleGetCurrentlyPlaying = async () => {
    try {
      // Check if permission is granted
      const hasPermission = await hasNotificationPermission();

      if (!hasPermission) {
        // Show alert asking user to grant permission
        Alert.alert(
          'Permission Required',
          'To read currently playing songs, this app needs notification access. You will be taken to Settings to enable it.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Open Settings',
              onPress: async () => {
                try {
                  await requestNotificationPermission();
                } catch (error) {
                  Alert.alert('Error', 'Could not open settings. Please enable notification access manually in Settings → Apps → Lyricsionary → Notifications.');
                }
              },
            },
          ]
        );
        return;
      }

      const mediaInfo = await getCurrentlyPlayingMedia();

      if (mediaInfo) {
        // A song already saved opens straight in Learn
        const saved = findSavedSong(songs, mediaInfo.songName, mediaInfo.artistName);
        if (saved) {
          setCurrentSongId(saved.id);
          void trackSongOpen(saved.id);
          navigation.setParams({ songId: saved.id });
          navigation.navigate('Learn', { songId: saved.id });
          return;
        }
        setSongName(mediaInfo.songName);
        setArtistName(mediaInfo.artistName);
      } else {
        Alert.alert(
          'No Media Playing',
          'Could not detect any currently playing music. Please make sure a music app (Spotify, YouTube, etc.) is actively playing a song.'
        );
      }
    } catch (error) {
      console.error('Error getting currently playing media:', error);
      Alert.alert(
        'Error',
        'Failed to read currently playing media. Please make sure notification access is enabled in Settings.'
      );
    }
  };

  const handleMatchedSongsFabPress = () => {
    const { matchedSongsSearchQuery } = useStore.getState();
    if (matchedSongsSearchQuery) {
      navigation.navigate('Songs', { searchQuery: matchedSongsSearchQuery });
    }
  };

  const confirmDeleteTranslation = (i: number) => {
    Alert.alert(
      'Delete Translation',
      `Are you sure you want to delete the ${tabNames[i]?.name ?? translations[i]?.language} translation?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            setTranslations(translations.filter((_, idx) => idx !== i));
            const shift = (map: Record<number, string>) => {
              const next: Record<number, string> = {};
              Object.entries(map).forEach(([key, value]) => {
                const idx = parseInt(key);
                if (idx === i + 1) return;
                next[idx > i + 1 ? idx - 1 : idx] = value;
              });
              return next;
            };
            setPendingSourceUrls(shift(pendingSourceUrls));
            setPendingPageTitles(shift(pendingPageTitles));
            if (activeTab === i + 1) setActiveTab(0);
            else if (activeTab > i + 1) setActiveTab(activeTab - 1);
          },
        },
      ]
    );
  };

  /* ─── Shared Controls ─────────────────────────────────────── */
  /** The page a column's lyrics are from: the original's, then each translation's */
  const columnUrl = (c: number) => (c === 0 ? pendingSourceUrls[0] ?? songSourceUrl : pendingSourceUrls[c] ?? translations[c - 1]?.sourceUrl ?? '');
  const versionChips = (
    <OriginalVersions
      extras={extraOriginals}
      urlOf={(v) => (v === 0 ? columnUrl(0) : pendingSourceUrls[-v] ?? extraOriginals[v - 1]?.sourceUrl ?? '')}
      selected={version}
      onSelect={(v) => {
        // Tapping the one shown hides or shows its link, as the tabs do
        setShowSourceUrl(activeTab !== 0 || version !== v || !showSourceUrl);
        setVersion(v);
        setActiveTab(0);
      }}
      onRemove={(v) => {
        setExtraOriginals((prev) => prev.filter((_, i) => i !== v - 1));
        setPendingSourceUrls((prev) => Object.fromEntries(Object.entries(prev).filter(([key]) => Number(key) >= 0)));
        setVersion(0);
      }}
      onAdd={() => {
        setExtraOriginals((prev) => [...prev, { id: Date.now().toString(36), lyrics: '' }]);
        setVersion(extraOriginals.length + 1);
        setActiveTab(0);
      }}
    />
  );
  const selectLinesButton = (compact: boolean) => (
    <TouchableOpacity
      style={[compact ? styles.colChip : styles.toggle, selectMode && styles.toggleActive]}
      onPress={() => {
        setSelectMode(!selectMode);
        setSelectedLines(new Set());
        // On a phone the original isn't beside the translation, so it's shown to pick its lines
        if (!selectMode && !isWide) setIsShowingOriginal(true);
      }}
      accessibilityRole="button"
      accessibilityLabel="Select lines to translate"
      accessibilityState={{ selected: selectMode }}
    >
      <Ionicons name="checkmark-done" size={compact ? 14 : 18} color={selectMode ? Colors.white : Colors.primaryLight} />
      <Text style={[compact ? styles.colChipText : styles.toggleText, selectMode && styles.toggleTextActive]}>Select lines</Text>
    </TouchableOpacity>
  );
  /** A translation tab's own title for the song */
  const titleBox = (tab: number, compact: boolean) => {
    const t = translations[tab - 1];
    if (!t) return null;
    return (
      <View style={compact ? styles.colTitle : styles.titleBox}>
        <DialogInput
          style={styles.titleInput}
          value={t.title ?? ''}
          onChangeText={(title) => setTranslations((prev) => prev.map((other, i) => (i === tab - 1 ? { ...other, title: title || undefined } : other)))}
          placeholder="Title in this language"
          placeholderTextColor={Colors.textMuted}
          accessibilityLabel={`${tabNames[tab - 1]?.name ?? t.language} title`}
          multiline
          blurOnSubmit
        />
        {!!songName.trim() && !isRomanized(t.language) && (
          <TouchableOpacity style={styles.colChip} onPress={() => translateTitle(tab)} accessibilityRole="button" accessibilityLabel="Translate title in DeepL">
            <Ionicons name="language" size={14} color={Colors.primaryLight} />
            <Text style={styles.colChipText}>Translate title</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };
  const sourceLink = (
    <TouchableOpacity style={styles.sourceLink} onPress={() => openWebPage(navigation, currentSourceUrl, setWebUrl)} accessibilityRole="link">
      <SiteIcon url={currentSourceUrl} size={20} fallback="link-outline" />
      <Text style={styles.sourceLinkText}>{pageTitle || currentSourceUrl}</Text>
    </TouchableOpacity>
  );
  const buttonDisplayPositions = isEditMode ? 'flex-end' : (currentSongId ? 'space-between' : 'flex-end');
  const addTranslationButton = (
    <LanguageSelect
      value=""
      languages={addChoices}
      priorityLanguages={[pickedFrom]}
      learningFirst={false}
      onValueChange={handleAddTranslation}
      trigger={(open) => (
        <TouchableOpacity style={styles.addTab} onPress={open}>
          <Ionicons name="add" size={14} color={Colors.primaryLight} />
          <Text style={styles.addTabText}>Add Translation</Text>
        </TouchableOpacity>
      )}
    />
  );
  const infoPanel = (
    <View style={styles.infoPanel}>
      <View style={[styles.header, { justifyContent: buttonDisplayPositions }]}>
        {!isEditMode && currentSongId && (
          <TouchableOpacity
            {...shortcut('Esc')}
            style={styles.iconButton}
            onPress={handleBack}
            accessibilityRole="button"
            accessibilityLabel="Back to song"
          >
            <Ionicons name="arrow-back" size={22} color={Colors.primary} />
          </TouchableOpacity>
        )}
        {isEditingMetadata && <Text style={styles.title}>{isEditMode ? 'Edit Lyrics' : 'New Lyrics'}</Text>}
        {!isEditingMetadata && (
          <View style={styles.titleReplacement}>
            <SongMetadataHeader
              songName={songName}
              artistName={artistName}
              originalLanguages={originalLanguages}
              isEditing={false}
              onPress={() => setIsEditingMetadata(true)}
            />
          </View>
        )}
        <View style={styles.headerRight}>
          {isEditMode && (
            <TouchableOpacity
              {...shortcut('N')}
              style={styles.iconButton}
              onPress={handleNew}
              accessibilityRole="button"
              accessibilityLabel="Create new song"
            >
              <Ionicons name="add" size={22} color={Colors.primary} />
            </TouchableOpacity>
          )}
          {!isEditMode && Platform.OS === 'android' && (
            <TouchableOpacity
              style={styles.iconButton}
              onPress={handleGetCurrentlyPlaying}
              accessibilityRole="button"
              accessibilityLabel="Use currently playing song"
            >
              <Ionicons name="musical-note" size={22} color={Colors.primary} />
            </TouchableOpacity>
          )}
        </View>
      </View>
      {isEditingMetadata && (
        <SongMetadataHeader
          songName={songName}
          artistName={artistName}
          originalLanguages={originalLanguages}
          isEditing={true}
          onSongNameChange={setSongName}
          onArtistNameChange={setArtistName}
          onLanguagesChange={setOriginalLanguages}
          showLanguageSelect={true}
        />
      )}
      {!currentLyrics && (
        <View style={styles.searchButtonRow}>
          <TouchableOpacity
            style={[styles.searchButton, searchDisabled && styles.disabled]}
            disabled={searchDisabled}
            onPress={handleGoogleSearch}
          >
            <Ionicons name="search" size={18} color={Colors.white} />
            <Text style={styles.searchButtonText}>Google Search</Text>
          </TouchableOpacity>
          {activeTab > 0 && originalLyrics && !isRomanized(translations[activeTab - 1]?.language ?? '') && (
            <TouchableOpacity
              style={[styles.searchButton, styles.deeplButton]}
              onPress={handleGetTranslation}
            >
              <Ionicons name="language" size={18} color={Colors.white} />
              <Text style={styles.searchButtonText}>Get Translation</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
      <ScrollView horizontal {...sidewaysTouch} showsHorizontalScrollIndicator={false} style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tab, styles.originalTab, activeTab === 0 && styles.tabActive]}
          onPress={() => {
            if (activeTab === 0) {
              setShowSourceUrl(!showSourceUrl);
            } else {
              setActiveTab(0);
              setShowSourceUrl(true);
              // Disable side-by-side mode when switching to original tab
              setIsShowingOriginal(false);
            }
          }}
        >
          <SiteIcon url={columnUrl(0)} size={14} />
          <Text style={[styles.tabText, activeTab === 0 && styles.tabTextActive]}>Original</Text>
        </TouchableOpacity>
        {translations.map((t, i) => (
          <TouchableOpacity
            key={i}
            style={[styles.tab, activeTab === i + 1 && styles.tabActive]}
            onPress={() => {
              if (activeTab === i + 1) {
                setShowSourceUrl(!showSourceUrl);
              } else {
                setActiveTab(i + 1);
                setShowSourceUrl(true);
              }
            }}
          >
            <SiteIcon url={columnUrl(i + 1)} size={14} />
            <Text style={[
              styles.tabText,
              activeTab === i + 1 && styles.tabTextActive
            ]}>
              {tabNames[i]?.name ?? t.language}
            </Text>
            {activeTab === i + 1 && (
              <TouchableOpacity
                style={styles.tabPencil}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`Rename the ${tabNames[i]?.name ?? t.language} translation`}
                onPress={() => { setRenameText(t.label ?? ''); setRenameTab(i + 1); }}
              >
                <Ionicons name="pencil" size={13} color={Colors.white} />
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.deleteButton}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${tabNames[i]?.name ?? t.language} translation`}
              onPress={() => confirmDeleteTranslation(i)}
            >
              <Ionicons name="close" size={14} color={activeTab === i + 1 ? Colors.white : Colors.textSecondary} />
            </TouchableOpacity>
          </TouchableOpacity>
        ))}
        {addTranslationButton}
      </ScrollView>
      {activeTab === 0 && (extraOriginals.length > 0 || !!originalLyrics.trim()) && (
        <ScrollView horizontal {...sidewaysTouch} showsHorizontalScrollIndicator={false} style={styles.versionRow} contentContainerStyle={styles.versionRowContent}>
          {versionChips}
        </ScrollView>
      )}
      {(translations.length > 0 && activeTab > 0 || currentLyrics.length > 0) && (
        <View style={styles.togglesRow}>
          {translations.length > 0 && activeTab > 0 && (
            <TouchableOpacity
              style={[styles.toggle, isShowingOriginal && styles.toggleActive]}
              onPress={() => setIsShowingOriginal(!isShowingOriginal)}
            >
              <Ionicons name="language-outline" size={18} color={isShowingOriginal ? Colors.white : Colors.primaryLight} />
              <Text style={[styles.toggleText, isShowingOriginal && styles.toggleTextActive]}>
                Show Original
              </Text>
            </TouchableOpacity>
          )}
          {activeTab > 0 && !!originalLyrics.trim() && !isRomanized(translations[activeTab - 1]?.language ?? '') && selectLinesButton(false)}
        </View>
      )}
      {activeTab > 0 && titleBox(activeTab, false)}
      {showSourceUrl && !!currentSourceUrl && (
        <View style={styles.sourceRow}>{sourceLink}</View>
      )}
    </View>
  );

  /* ─── Wide layout: controls in a header bar, one column per original/translation ─── */
  const columnNames = ['Original', ...translations.map((t, i) => tabNames[i]?.name ?? t.language)];
  const columnHeaders = columnNames.map((name, c) => {
    return (
      <View key={c} style={styles.colHeader}>
        {c > 0 && <View style={styles.colHeaderTop}>
          <TouchableOpacity
            style={styles.colName}
            onPress={() => {
              if (activeTab === c) setShowSourceUrl(!showSourceUrl);
              else { setActiveTab(c); setShowSourceUrl(true); }
            }}
            accessibilityRole="button"
            accessibilityLabel={`Select the ${name} column`}
          >
            <SiteIcon url={columnUrl(c)} size={14} />
            <Text style={[styles.colNameText, activeTab === c && styles.colNameActive]} numberOfLines={1}>{name}</Text>
          </TouchableOpacity>
          {c > 0 && (
            <TouchableOpacity
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={`Rename the ${name} translation`}
              onPress={() => { setRenameText(translations[c - 1]?.label ?? ''); setRenameTab(c); }}
            >
              <Ionicons name="pencil" size={13} color={Colors.textSecondary} />
            </TouchableOpacity>
          )}
          <View style={{ flex: 1 }} />
          {c > 0 && activeTab === c && !!originalLyrics.trim() && !isRomanized(translations[c - 1]?.language ?? '') && selectLinesButton(true)}
          {c > 0 && (
            <TouchableOpacity
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${name} translation`}
              onPress={() => confirmDeleteTranslation(c - 1)}
            >
              <Ionicons name="close" size={16} color={Colors.textSecondary} />
            </TouchableOpacity>
          )}
          {c === translations.length && (
            <View style={styles.colAdd}>
              <View style={styles.wideDivider} />
              {addTranslationButton}
            </View>
          )}
        </View>}
        {c > 0 && titleBox(c, true)}
        {c === 0 && (
          <View style={styles.colVersions}>
            {versionChips}
            {translations.length === 0 && <View style={styles.colAdd}>{addTranslationButton}</View>}
          </View>
        )}
      </View>
    );
  });
  const columnLyrics = [version > 0 ? extraOriginals[version - 1]?.lyrics ?? '' : originalLyrics, ...translations.map((t) => t.lyrics)];

  const showWideLinks = !currentLyrics || (showSourceUrl && !!currentSourceUrl);
  const wideHeader = (
    <View style={styles.wideHeader}>
      <View style={styles.wideHeaderTop}>
      <View style={[styles.wideLead, isEditingMetadata && styles.wideLeadEditing]}>
        {!isEditMode && currentSongId && (
          <TouchableOpacity {...shortcut('Esc')} style={styles.iconButton} onPress={handleBack} accessibilityRole="button" accessibilityLabel="Back to song">
            <Ionicons name="arrow-back" size={22} color={Colors.primary} />
          </TouchableOpacity>
        )}
        <View style={[styles.wideTitle, isEditingMetadata && styles.wideTitleEditing]}>
          <SongMetadataHeader
            songName={songName}
            artistName={artistName}
            originalLanguages={originalLanguages}
            isEditing={isEditingMetadata}
            inline
            onPress={() => setIsEditingMetadata(true)}
            onSongNameChange={setSongName}
            onArtistNameChange={setArtistName}
            onLanguagesChange={setOriginalLanguages}
            showLanguageSelect={true}
          />
        </View>
      </View>
      <View style={styles.wideButtons}>
        <View style={styles.wideActions}>
          <EditorActionButtons
            showPasteAction={!currentLyrics.trim()}
            isEditMode={isEditMode}
            hasChanges={hasChanges}
            isSaving={isSaving}
            allEmpty={allEmpty}
            onPaste={handlePaste}
            onSave={handleSave}
            onReset={handleReset}
            onClear={handleClear}
          />
        </View>
        {isEditMode && (
          <View style={styles.wideNewGroup}>
            <View style={styles.wideDivider} />
            <TouchableOpacity {...shortcut('N')} style={styles.wideNew} onPress={handleNew} accessibilityRole="button" accessibilityLabel="Create new song">
              <Ionicons name="add" size={18} color={Colors.primary} />
              <Text style={styles.wideNewText}>New</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
      </View>
      {showWideLinks && (
        <View style={styles.wideLinks}>
        {!currentLyrics && (
          <TouchableOpacity style={[styles.wideChip, searchDisabled && styles.disabled]} disabled={searchDisabled} onPress={handleGoogleSearch}>
            <Ionicons name="search" size={15} color={Colors.primaryLight} />
            <Text style={styles.wideChipText}>Search lyrics on Google</Text>
          </TouchableOpacity>
        )}
        {!currentLyrics && activeTab > 0 && originalLyrics && !isRomanized(translations[activeTab - 1]?.language ?? '') && (
          <TouchableOpacity style={styles.wideChip} onPress={handleGetTranslation}>
            <Ionicons name="language" size={15} color={Colors.primaryLight} />
            <Text style={styles.wideChipText}>Get Translation</Text>
          </TouchableOpacity>
        )}
        {showSourceUrl && !!currentSourceUrl && sourceLink}
        </View>
      )}
    </View>
  );

  const bilingualReferenceLines = (isShowingOriginal || selectMode) && activeTab > 0
    ? originalLyrics.split('\n')
    : undefined;

  const lyricsPanel = (
    <View style={styles.lyricsContainer}>
      <View style={styles.lyricsInputWrapper}>
        <LyricsEditor
          lyrics={currentLyrics}
          onLyricsChange={setCurrentLyrics}
          showLineNumbers={true}
          referenceLines={bilingualReferenceLines}
          onFocus={() => setIsEditingMetadata(false)}
          revealLine={openedLine && openedLine.songId === editSongId ? {
            index: openedLine.index,
            key: `${openedLine.key}-${activeTab}`,
            focus: openedLine.focus && activeTab === 0,
          } : null}
          onLeaveRevealedLine={() => setOpenedLine(null)}
          selection={selectMode ? { selected: selectedLines, onToggle: toggleLine } : null}
        />
      </View>
    </View>
  );

  const selectBar = (
    <View style={styles.selectBar}>
      <Text style={styles.selectCount}>{selectedLines.size} selected</Text>
      <View style={styles.selectChips}>
        <TouchableOpacity style={styles.selectChip} onPress={selectEmpty}>
          <Text style={styles.selectChipText}>Empty</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.selectChip} onPress={selectAll}>
          <Text style={styles.selectChipText}>All</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.selectChip} onPress={() => setSelectedLines(new Set())}>
          <Text style={styles.selectChipText}>None</Text>
        </TouchableOpacity>
      </View>
      <TouchableOpacity
        style={[styles.selectTranslate, selectedLines.size === 0 && styles.disabled]}
        disabled={selectedLines.size === 0}
        onPress={translateSelected}
      >
        <Ionicons name="language" size={18} color={Colors.white} />
        <Text style={styles.searchButtonText}>Translate with DeepL</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <ScreenWrapper>
      {deeplBar}
      {isWide ? (
        <View style={styles.wideLayout}>
          {wideHeader}
          <EditorColumns
            columns={columnLyrics}
            headers={columnHeaders}
            activeColumn={activeTab}
            onActivate={(c) => { if (c !== activeTab) { setActiveTab(c); setShowSourceUrl(true); } setIsEditingMetadata(false); }}
            onChange={setColumnLyrics}
            revealLine={openedLine && openedLine.songId === editSongId ? {
              index: openedLine.index,
              key: `${openedLine.key}-${activeTab}`,
              focus: openedLine.focus && activeTab === 0,
            } : null}
            onLeaveRevealedLine={() => setOpenedLine(null)}
            selection={selectMode ? { selected: selectedLines, onToggle: toggleLine } : null}
          />
          {selectMode && selectBar}
        </View>
      ) : (
        <View style={styles.narrowLayout}>
          {infoPanel}
          {lyricsPanel}
          {selectMode ? selectBar : <EditorActionButtons
            showPasteAction={!currentLyrics.trim()}
            isEditMode={isEditMode}
            hasChanges={hasChanges}
            isSaving={isSaving}
            allEmpty={allEmpty}
            onPaste={handlePaste}
            onSave={handleSave}
            onReset={handleReset}
            onClear={handleClear}
          />}
        </View>
      )}

      <ConfirmDialog
        visible={heldImport !== null}
        title="Replace unsaved edits?"
        message="New lyrics came in from the extension. Opening them drops the edits you haven't saved here."
        confirmText="Replace"
        cancelText="Keep my edits"
        destructive
        onCancel={() => setHeldImport(null)}
        onConfirm={() => {
          replaceEditsRef.current = true;
          navigation.setParams(heldImport ?? {});
          setHeldImport(null);
        }}
      />

      <Dialog
        visible={renameTab !== null}
        title="Name this translation"
        onClose={() => setRenameTab(null)}
        closeOnOutsideTap={false}
        footer={<DialogButtons onCancel={() => setRenameTab(null)} confirmText="Save" onConfirm={saveRename} />}
      >
        <DialogInput
          style={dialogStyles.input}
          value={renameText}
          onChangeText={setRenameText}
          placeholder={renameTab !== null ? translations[renameTab - 1]?.language : ''}
          placeholderTextColor={Colors.textSecondary}
          autoFocus
          maxLength={30}
          onSubmitEditing={saveRename}
        />
      </Dialog>

      {/* FAB for matched songs */}
      {!isEditMode && matchedSongsSearchQuery && matchedSongsCount > 0 && (
        <FabBubble
          icon="musical-notes"
          text={matchedSongsCount === 1 ? 'Already Saved!' : `Found ${matchedSongsCount} songs`}
          onPress={handleMatchedSongsFabPress}
          right={40}
          bottom={0}
          tailPosition="right"
          tailOffset={20}
        />
      )}
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  /* Layouts */
  wideLayout: {
    flex: 1,
    gap: 14,
  },
  wideHeader: {
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 14,
  },
  wideHeaderTop: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12 },
  // The arrow and the names stay together. Too wide for the row, this takes a row of its own and shrinks to it (LYR-380)
  wideLead: { flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 1, minWidth: 0, maxWidth: '100%' },
  wideLeadEditing: { alignItems: 'flex-start' },
  // The buttons move down together, still at the right end
  wideButtons: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 12, flexShrink: 1, maxWidth: '100%', marginLeft: 'auto' },
  wideLinks: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12 },
  wideTitle: { flexShrink: 1, minWidth: 0, maxWidth: 420 },
  wideTitleEditing: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  sourceLink: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1, minWidth: 0 },
  // An address has no spaces to wrap at, so it breaks anywhere
  sourceLinkText: { flexShrink: 1, color: Colors.primary, fontSize: 14, ...(Platform.OS === 'web' ? ({ wordBreak: 'break-word' } as object) : {}) },
  wideActions: { width: 260, maxWidth: '100%', marginBottom: -16 },
  wideNewGroup: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  wideDivider: { width: 1, height: 28, backgroundColor: Colors.border },
  wideNew: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 10, backgroundColor: Colors.surfaceLight },
  wideNewText: { color: Colors.primaryLight, fontSize: 14, fontWeight: '600' },
  wideChip: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 8, height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: Colors.surfaceLight },
  wideChipText: { color: Colors.primaryLight, fontSize: 14 },
  colHeader: { paddingHorizontal: 12, paddingVertical: 8, gap: 6 },
  colVersions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  colHeaderTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, minHeight: 28 },
  colAdd: { flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 'auto' },
  colName: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  colNameText: { color: Colors.textSecondary, fontSize: 14, fontWeight: '700' },
  colNameActive: { color: Colors.text },
  colChip: { ...ui.outlineButtonCompact, minHeight: 28, paddingHorizontal: 10 },
  colChipText: ui.outlineCompactText,
  narrowLayout: {
    flex: 1,
  },
  infoPanel: {},
  titleBox: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingBottom: 8 },
  colTitle: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, paddingTop: 6 },
  titleInput: { flexGrow: 1, flexBasis: 160, color: Colors.text, fontSize: 14, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  headerRight: {
    flexDirection: 'row',
    gap: 8,
    zIndex: 1,
  },
  title: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontSize: 26,
    fontWeight: '700',
    color: Colors.text,
  },
  titleReplacement: {
    flex: 1,
    marginHorizontal: 8,
  },
  // A header icon button: bare, 44 square (LYR-183)
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.button,
    zIndex: 1,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 12,
    paddingHorizontal: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  searchButtonRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  searchButton: {
    ...ui.button,
    flex: 1,
  },
  deeplButton: {
    backgroundColor: Colors.success,
  },
  searchButtonText: ui.buttonText,
  disabled: ui.disabled,
  tabBar: {
    flexGrow: 0,
    marginBottom: 10,
  },
  // Translation tabs use the app's filter chip (LYR-183); room on the right for the close button
  tab: {
    ...ui.chip,
    paddingRight: 32,
    position: 'relative',
    marginRight: 8,
  },
  originalTab: {
    paddingRight: 12,
  },
  tabPencil: {
    marginRight: 2,
  },
  deleteButton: {
    position: 'absolute',
    right: 10,
  },
  versionRow: {
    flexGrow: 0,
    marginTop: 8,
  },
  versionRowContent: {
    gap: 8,
    paddingHorizontal: 2,
  },
  sourceRow: {
    marginBottom: 10,
  },
  tabActive: ui.chipOn,
  tabText: ui.chipText,
  tabTextActive: ui.chipTextOn,
  // Dashed: nothing here yet, tap to add
  addTab: ui.addChip,
  addTabText: ui.addText,
  lyricsContainer: {
    flex: 1,
    marginBottom: 10,
  },
  lyricsInputWrapper: {
    flex: 1,
    minHeight: 120,
    backgroundColor: Colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  selectBar: {
    paddingVertical: 10,
    gap: 8,
  },
  selectCount: {
    color: Colors.textSecondary,
    fontSize: 13,
  },
  selectChips: {
    flexDirection: 'row',
    gap: 8,
  },
  selectChip: ui.outlineButtonCompact,
  selectChipText: ui.outlineCompactText,
  deeplBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    marginHorizontal: 12,
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.primary,
    backgroundColor: Colors.surface,
  },
  deeplBarText: { color: Colors.text, fontSize: 13 },
  deeplBarError: { color: '#e5534b', fontSize: 12, marginTop: 2 },
  deeplBarButton: ui.outlineButtonCompact,
  deeplBarPrimary: ui.buttonOn,
  deeplBarButtonText: ui.outlineCompactText,
  selectTranslate: ui.button,
  togglesRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  // The app's outlined button; solid when on (LYR-183)
  toggle: ui.outlineButton,
  toggleActive: ui.buttonOn,
  toggleText: ui.outlineText,
  toggleTextActive: { color: Colors.white },
});
