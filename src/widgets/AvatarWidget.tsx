// Android home screen widget for the companion. The iOS one is SwiftUI in
// `targets/avatar-widget/`; both draw from the same snapshot
// (`src/lib/avatarWidget.ts`) and look the same: the creature on the
// companion tile, dimmed by mood, and on the wide size its name, mood line
// and progress to the next stage.
//
// These components are rendered by react-native-android-widget into native
// RemoteViews, not by React Native, so only its own primitives work here.
import React from 'react';
import {
  FlexWidget,
  ImageWidget,
  OverlapWidget,
  TextWidget,
  type HexColor,
} from 'react-native-android-widget';
import { Colors, CompanionTile } from '../constants/theme';
import { WIDGET_TAP_URL, widgetViewFor, type WidgetSnapshot } from '../lib/avatarWidget';

export const ANDROID_WIDGET_SMALL = 'RyzrCompanion';
export const ANDROID_WIDGET_WIDE = 'RyzrCompanionWide';

const hex = (c: string) => c as HexColor;
const TAP = { clickAction: 'OPEN_URI', clickActionData: { uri: WIDGET_TAP_URL } } as const;

// The moonlit companion tile. RemoteViews only draw linear gradients, so the
// overhead spotlight becomes top-light to bottom-dark between the tile's
// outer stops. The widget shows stills only (never clips), so it need not
// match the baked clip gradient exactly — only read as the same alcove.
const TILE_BG = {
  backgroundGradient: {
    from: hex(CompanionTile.stops[0].color),
    to: hex(CompanionTile.stops[CompanionTile.stops.length - 1].color),
    orientation: 'TOP_BOTTOM',
  },
} as const;

function Creature({ snapshot, size }: { snapshot: WidgetSnapshot; size: number }) {
  const view = widgetViewFor(snapshot);
  return (
    <OverlapWidget style={{ width: size, height: size }}>
      <ImageWidget image={view.image as `https:${string}`} imageWidth={size} imageHeight={size} />
      {/* Same dim overlay CompanionArt puts over a still in the app. */}
      <FlexWidget
        style={{
          width: size,
          height: size,
          // Colors.background, as in CompanionArt.
          backgroundColor: `rgba(11, 15, 26, ${view.dim})`,
        }}
      />
    </OverlapWidget>
  );
}

function Empty() {
  return (
    <FlexWidget
      {...TAP}
      style={{
        height: 'match_parent',
        width: 'match_parent',
        ...TILE_BG,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 12,
      }}
    >
      <TextWidget
        text="Open RYZR to wake your companion"
        style={{ color: hex(Colors.textSecondary), fontSize: 13, textAlign: 'center' }}
      />
    </FlexWidget>
  );
}

export function AvatarWidgetSmall({ snapshot }: { snapshot: WidgetSnapshot | null }) {
  if (!snapshot) return <Empty />;
  return (
    <FlexWidget
      {...TAP}
      accessibilityLabel={`${snapshot.stageName}. Open RYZR`}
      style={{
        height: 'match_parent',
        width: 'match_parent',
        ...TILE_BG,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Creature snapshot={snapshot} size={130} />
    </FlexWidget>
  );
}

export function AvatarWidgetWide({ snapshot }: { snapshot: WidgetSnapshot | null }) {
  if (!snapshot) return <Empty />;
  const view = widgetViewFor(snapshot);
  const barWidth = 150;
  const filled = Math.max(4, Math.round(barWidth * snapshot.progress));
  return (
    <FlexWidget
      {...TAP}
      accessibilityLabel={`${snapshot.stageName}. ${view.line} Open RYZR`}
      style={{
        height: 'match_parent',
        width: 'match_parent',
        ...TILE_BG,
        borderRadius: 22,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
      }}
    >
      <Creature snapshot={snapshot} size={120} />
      <FlexWidget style={{ flex: 1, marginLeft: 12, flexDirection: 'column', justifyContent: 'center' }}>
        <TextWidget
          text={snapshot.characterName.toUpperCase()}
          style={{ color: hex(Colors.textSecondary), fontSize: 11, fontWeight: '700', fontFamily: 'monospace' }}
        />
        <TextWidget
          text={snapshot.stageName}
          style={{ color: hex(Colors.text), fontSize: 20, fontWeight: '800', marginTop: 2 }}
          maxLines={1}
          truncate="END"
        />
        <TextWidget
          text={view.line}
          style={{ color: hex(Colors.textSecondary), fontSize: 13, marginTop: 4 }}
          maxLines={2}
          truncate="END"
        />
        <FlexWidget
          style={{
            width: barWidth,
            height: 6,
            marginTop: 10,
            borderRadius: 3,
            backgroundColor: hex(Colors.surface3),
          }}
        >
          <FlexWidget
            style={{
              width: filled,
              height: 6,
              borderRadius: 3,
              backgroundColor: hex(Colors.primary),
            }}
          />
        </FlexWidget>
        <TextWidget
          text={snapshot.nextStageName ? `Next: ${snapshot.nextStageName}` : 'Fully grown'}
          style={{ color: hex(Colors.muted), fontSize: 11, marginTop: 4 }}
        />
      </FlexWidget>
    </FlexWidget>
  );
}

export function renderAvatarWidget(widgetName: string, snapshot: WidgetSnapshot | null) {
  return widgetName === ANDROID_WIDGET_WIDE ? (
    <AvatarWidgetWide snapshot={snapshot} />
  ) : (
    <AvatarWidgetSmall snapshot={snapshot} />
  );
}
