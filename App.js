import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

const SITE = 'https://westcorksales.com';
const API = SITE + '/wp-json/west-cork-sales/v1/listings';
const STORAGE = 'west-cork-sales.saved';
const green = '#203830';

async function openSite(url) {
  try {
    const target = new URL(url, SITE);
    if (target.origin !== SITE) throw new Error('Invalid site URL');
    await Linking.openURL(target.href);
  } catch {
    Alert.alert('Could not open West Cork Sales', 'Please try again.');
  }
}

function Button({ children, onPress, secondary = false, selected, disabled }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled }} disabled={disabled}
      style={[styles.button, secondary && styles.secondary, disabled && styles.disabled]} onPress={onPress}>
      <Text style={secondary ? styles.secondaryText : styles.buttonText}>{children}</Text>
    </Pressable>
  );
}

function Catalogue() {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState({ search: '', category: '' });
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [storageReady, setStorageReady] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [saved, setSaved] = useState([]);
  const [detail, setDetail] = useState(null);
  const request = useRef(null);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(STORAGE).then(value => {
      if (mounted && value) {
        const records = JSON.parse(value);
        if (Array.isArray(records)) setSaved(records);
      }
    }).catch(() => {}).finally(() => { if (mounted) setStorageReady(true); });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (storageReady) AsyncStorage.setItem(STORAGE, JSON.stringify(saved)).catch(() => {});
  }, [saved, storageReady]);

  async function load(nextPage, currentFilter) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setFailed(false);
    const params = new URLSearchParams({ ...currentFilter, page: String(nextPage) });
    const timer = setTimeout(() => controller.abort('timeout'), 12000);
    try {
      const response = await fetch(API + '?' + params, { signal: controller.signal });
      if (!response.ok) throw new Error('Could not load catalogue');
      const data = await response.json();
      if (!Array.isArray(data.items) || !Array.isArray(data.categories)) throw new Error('Invalid catalogue');
      if (request.current !== controller) return;
      setItems(previous => nextPage === 1 ? data.items : [...new Map([...previous, ...data.items].map(item => [item.id, item])).values()]);
      setCategories(data.categories);
      setPage(nextPage);
      setMore(Boolean(data.hasMore));
      setReady(true);
    } catch {
      if (request.current === controller) setFailed(true);
    } finally {
      clearTimeout(timer);
      if (request.current === controller) setBusy(false);
    }
  }

  useEffect(() => {
    setItems([]);
    setPage(0);
    setReady(false);
    setMore(false);
    load(1, filter);
    return () => {
      const current = request.current;
      request.current = null;
      current?.abort();
    };
  }, [filter]);

  function isSaved(id) { return saved.some(item => item.id === id); }
  function toggleSaved(item) {
    setSaved(previous => previous.some(record => record.id === item.id)
      ? previous.filter(record => record.id !== item.id) : [...previous, item]);
  }
  function search() { setFilter(previous => ({ ...previous, search: query.trim() })); }
  const visible = savedOnly ? saved : items;

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.brand}>West Cork Sales</Text>
        <View style={styles.accountLinks}>
          <Pressable accessibilityRole="link" onPress={() => openSite('/?sales_owner=1')} style={styles.accountLink}>
            <Text style={styles.accountLinkText}>Staff Login</Text>
          </Pressable>
          <Pressable accessibilityRole="link" onPress={() => openSite('/wp-login.php?redirect_to=' + encodeURIComponent(SITE + '/?sell=1'))} style={styles.accountLink}>
            <Text style={styles.accountLinkText}>Seller Login</Text>
          </Pressable>
        </View>
      </View>
      <FlatList data={visible} keyExtractor={item => String(item.id)} contentContainerStyle={styles.content}
        refreshing={!savedOnly && busy && ready && page <= 1} onRefresh={() => load(1, filter)}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.stack}>
            <View style={styles.hero}><Text style={styles.eyebrow}>Skibbereen, West Cork</Text>
              <Text accessibilityRole="header" style={styles.heading}>Equipment for sale</Text>
              <Text style={styles.copy}>Used workshop equipment, farm machinery and tools.</Text>
            </View>
            <View style={styles.row}>
              <Button selected={!savedOnly} secondary={savedOnly} onPress={() => setSavedOnly(false)}>Browse</Button>
              <Button selected={savedOnly} secondary={!savedOnly} onPress={() => setSavedOnly(true)}>Saved ({saved.length})</Button>
            </View>
            {!savedOnly && <>
              <View style={styles.row}>
                <TextInput accessibilityLabel="Search listings" placeholder="Search listings" placeholderTextColor="#59675d"
                  maxLength={100} value={query} onChangeText={setQuery} onSubmitEditing={search}
                  returnKeyType="search" style={styles.search} />
                <Button onPress={search}>Search</Button>
              </View>
              <ScrollView horizontal keyboardShouldPersistTaps="handled" contentContainerStyle={styles.row}>
                {[{ id: '', name: 'All categories' }, ...categories].map(category => (
                  <Button key={category.id} selected={filter.category === category.id}
                    secondary={filter.category !== category.id}
                    onPress={() => setFilter(previous => ({ ...previous, category: category.id }))}>{category.name}</Button>
                ))}
              </ScrollView>
            </>}
          </View>
        }
        ListEmptyComponent={savedOnly ? <Text style={styles.copy}>Your saved listings will appear here.</Text>
          : busy ? <ActivityIndicator accessibilityLabel="Loading listings" color={green} />
          : ready && !failed ? <Text style={styles.copy}>No listings found.</Text> : null}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Pressable accessibilityRole="button" onPress={() => setDetail(item)}>
              {!!item.photos[0] && <Image source={{ uri: item.photos[0] }} style={styles.photo} resizeMode="cover" />}
              <View style={styles.cardBody}>
                <Text style={styles.eyebrow}>{item.status}</Text>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.price}>{item.price}</Text>
              </View>
            </Pressable>
            <View style={styles.cardAction}><Button secondary selected={isSaved(item.id)} disabled={!storageReady}
              onPress={() => toggleSaved(item)}>{isSaved(item.id) ? 'Remove from saved' : 'Save listing'}</Button></View>
          </View>
        )}
        ListFooterComponent={!savedOnly && (failed || more) ?
          <View style={styles.stack}>
            {failed && <Text accessibilityRole="alert" style={styles.copy}>Couldn’t load the latest listings.</Text>}
            <Button disabled={busy} onPress={() => load(failed ? (items.length ? page + 1 : 1) : page + 1, filter)}>
              {busy ? 'Loading…' : failed ? 'Try again' : 'Load more'}
            </Button>
          </View> : null}
      />
      <Modal visible={Boolean(detail)} animationType="slide" onRequestClose={() => setDetail(null)}>
        {detail && <SafeAreaProvider>
          <SafeAreaView style={styles.screen}>
            <ScrollView contentContainerStyle={styles.content}>
              <Button secondary onPress={() => setDetail(null)}>Back to listings</Button>
              <Text accessibilityRole="header" style={styles.heading}>{detail.title}</Text>
              <Text style={styles.price}>{detail.price}</Text>
              <Text style={styles.eyebrow}>{detail.status}{detail.condition ? ' · ' + detail.condition : ''}</Text>
              {detail.photos.map(uri => <Image key={uri} source={{ uri }} style={styles.detailPhoto} resizeMode="contain" />)}
              {!!detail.description && <Text style={styles.copy}>{detail.description}</Text>}
              <Button onPress={() => openSite(detail.url)}>View listing and enquire</Button>
            </ScrollView>
          </SafeAreaView>
        </SafeAreaProvider>}
      </Modal>
    </SafeAreaView>
  );
}

export default function App() {
  return <SafeAreaProvider><Catalogue /></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f6f5ef' },
  header: { backgroundColor: green, paddingHorizontal: 18, paddingVertical: 6, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: 12 },
  brand: { color: '#fff', fontSize: 20, fontWeight: '800' },
  accountLinks: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 },
  accountLink: { minHeight: 44, justifyContent: 'center' },
  accountLinkText: { color: '#fff', textDecorationLine: 'underline', fontSize: 15 },
  content: { padding: 18, gap: 16, width: '100%', maxWidth: 720, alignSelf: 'center' },
  stack: { gap: 12 },
  hero: { backgroundColor: '#dce7dc', borderRadius: 16, padding: 18, gap: 5 },
  heading: { color: green, fontSize: 30, fontWeight: '800' },
  eyebrow: { color: green, fontSize: 14, fontWeight: '700' },
  copy: { color: '#334238', fontSize: 16, lineHeight: 23 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  search: { backgroundColor: '#fff', flex: 1, minWidth: 0, borderColor: '#829286', borderWidth: 1, borderRadius: 8, minHeight: 44, paddingHorizontal: 10, fontSize: 16, color: green },
  button: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 8, borderWidth: 1, borderColor: green, backgroundColor: green, alignItems: 'center', justifyContent: 'center' },
  secondary: { backgroundColor: '#fff' },
  disabled: { opacity: 0.55 },
  buttonText: { color: '#fff', fontWeight: '700' },
  secondaryText: { color: green, fontWeight: '700' },
  card: { backgroundColor: '#fff', borderRadius: 12, overflow: 'hidden', borderColor: '#cdd5cc', borderWidth: 1 },
  cardBody: { padding: 14, gap: 4 },
  cardAction: { paddingHorizontal: 14, paddingBottom: 14, alignItems: 'flex-start' },
  photo: { width: '100%', aspectRatio: 4 / 3, backgroundColor: '#edf0e9' },
  detailPhoto: { width: '100%', aspectRatio: 4 / 3, borderRadius: 8, backgroundColor: '#edf0e9' },
  title: { color: '#203830', fontSize: 20, fontWeight: '700' },
  price: { color: '#203830', fontSize: 21, fontWeight: '800' },
});
