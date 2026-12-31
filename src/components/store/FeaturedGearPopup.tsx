// Gear pop-up on the Today tab: a different Store product each day, at most
// once a day per device.
//
// - Walks the active gear_products rows in Store order, starting from
//   FIRST_POPUP_ASIN, then loops. It moves on only when one is shown, so days
//   away never skip a product. Adding, hiding or rewording a row in the Table
//   Editor applies here too.
// - Remote off switch: app_config.today_gear_popup_enabled = false.
// - Offline or no active row: nothing shows, and the day isn't used up.

import React, { useEffect, useState } from 'react';
import { AppState, Modal, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Fonts } from '../../constants/theme';
import { supabase } from '../../lib/supabase';
import { FIRST_POPUP_ASIN, openAmazonProduct } from '../../lib/gear';
import { useFeatureFlags } from '../../lib/featureFlags';
import { localDayKey } from '../../lib/nutrition';
import { GearArtwork, GEAR_IMAGE_DISCLAIMER } from '../ui/GearArtwork';
import { GradientButton } from '../ui/GradientButton';
import { SectionLabel } from '../ui/SectionLabel';

interface FeaturedProduct {
  name: string;
  description: string;
  asin: string;
  icon: keyof typeof Ionicons.glyphMap;
}

const LAST_SHOWN_KEY = 'today_gear_popup_last_v1';

interface LastShown {
  day: string;
  asin: string;
}

function parseLastShown(raw: string | null): LastShown | null {
  try {
    return raw ? (JSON.parse(raw) as LastShown) : null;
  } catch {
    return null;
  }
}

/** The product after the last one shown; the starting one if that's unknown or gone. */
function nextProduct(products: FeaturedProduct[], lastAsin?: string): FeaturedProduct {
  const last = products.findIndex((p) => p.asin === lastAsin);
  if (last >= 0) return products[(last + 1) % products.length];
  return products.find((p) => p.asin === FIRST_POPUP_ASIN) ?? products[0];
}

/** `enabled`: the Today tab is on screen and nothing else is covering it. */
export function FeaturedGearPopup({ enabled }: { enabled: boolean }) {
  const flagOn = useFeatureFlags((s) => s.todayGearPopup);
  const [product, setProduct] = useState<FeaturedProduct | null>(null);
  const [visible, setVisible] = useState(false);
  const canShow = enabled && flagOn;

  useEffect(() => {
    if (!canShow) return;
    let active = true;

    const maybeShow = async () => {
      try {
        const today = localDayKey();
        const last = parseLastShown(await AsyncStorage.getItem(LAST_SHOWN_KEY));
        if (last?.day === today) return;
        const { data } = await supabase
          .from('gear_products')
          .select('name, description, asin, icon')
          .eq('is_active', true)
          .order('sort_order', { ascending: true });
        // The user may have moved on while this loaded.
        if (!active || !data || data.length === 0) return;
        const next = nextProduct(data as FeaturedProduct[], last?.asin);
        setProduct(next);
        setVisible(true);
        await AsyncStorage.setItem(LAST_SHOWN_KEY, JSON.stringify({ day: today, asin: next.asin }));
      } catch {
        // Never let a promo get in the way of the screen.
      }
    };

    maybeShow();
    // Phones keep the app open for days, so coming back to it counts as opening.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') maybeShow();
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, [canShow]);

  const close = () => setVisible(false);

  if (!product) return null;

  return (
    <Modal visible={visible && canShow} animationType="fade" transparent onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: '#000000CC', justifyContent: 'center', padding: 24 }}>
        <View
          accessibilityViewIsModal
          style={{
            width: '100%',
            maxWidth: 420,
            maxHeight: '90%',
            alignSelf: 'center',
            backgroundColor: Colors.surface,
            borderRadius: BorderRadius.xl,
            borderWidth: 1,
            borderColor: Colors.border,
          }}
        >
          <ScrollView contentContainerStyle={{ padding: 20 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <SectionLabel>Recommended gear</SectionLabel>
              <TouchableOpacity
                onPress={close}
                accessibilityRole="button"
                accessibilityLabel="Close"
                style={{ width: 44, height: 44, marginRight: -10, alignItems: 'center', justifyContent: 'center' }}
              >
                <Ionicons name="close" size={24} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <View style={{ alignItems: 'center', marginTop: 4 }}>
              <GearArtwork asin={product.asin} icon={product.icon} size={160} />
            </View>
            <Text style={{ color: Colors.text, fontFamily: Fonts.black, fontSize: 22, textAlign: 'center', marginTop: 12 }}>
              {product.name}
            </Text>
            <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.regular, fontSize: 15, lineHeight: 21, textAlign: 'center', marginTop: 6 }}>
              {product.description}
            </Text>
            <GradientButton
              title="View on Amazon"
              icon="open-outline"
              onPress={() => {
                close();
                openAmazonProduct(product.asin);
              }}
              style={{ marginTop: 20 }}
            />
            <TouchableOpacity
              onPress={close}
              accessibilityRole="button"
              style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 6 }}
            >
              <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.bold, fontSize: 15 }}>Not now</Text>
            </TouchableOpacity>
            <Text style={{ color: Colors.muted, fontFamily: Fonts.regular, fontSize: 11, lineHeight: 16, textAlign: 'center', marginTop: 6 }}>
              {`Affiliate link — as an Amazon Associate RYZR earns from qualifying purchases. ${GEAR_IMAGE_DISCLAIMER}`}
            </Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
