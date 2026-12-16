import { useState } from "react";
import { Keyboard, Pressable, Text, View } from "react-native";
import { palette } from "../../app/lib/appearance";
import type { Site } from "../../app/lib/hive-state";
import { Icon, s } from "./ui";

type Props = {
  sites: Site[];
  label: string;
  selected?: string;
  choose: (site: Site) => void;
  clear?: () => void;
};

export function SiteSelect({ sites, label, selected, choose, clear }: Props) {
  const [open, setOpen] = useState(false);
  const items = clear ? [null, ...sites] : sites;
  return (
    <View
      style={{
        borderRadius: 16,
        borderWidth: 1,
        borderColor: palette.field,
        backgroundColor: "white",
        overflow: "hidden",
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={selected || label}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [
          s.row,
          { paddingHorizontal: 14, minHeight: 48, paddingVertical: 8, gap: 8 },
          pressed && s.pressed,
        ]}
        onPress={() => {
          Keyboard.dismiss();
          setOpen(!open);
        }}
      >
        <Icon name="pin" size={19} color={palette.ochre} />
        <Text style={[s.body, { flex: 1 }]} numberOfLines={2}>
          {selected || label}
        </Text>
        <Icon name={open ? "up" : "down"} size={18} color={palette.muted} />
      </Pressable>
      {open &&
        items.map((site) => {
          const active = (site?.name ?? "") === (selected ?? "");
          return (
            <Pressable
              key={site?.name ?? ""}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => {
                setOpen(false);
                if (site) choose(site);
                else clear?.();
              }}
              style={({ pressed }) => [
                s.row,
                {
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  minHeight: 48,
                  borderTopWidth: 1,
                  borderColor: palette.line,
                  backgroundColor: active ? palette.cream : "white",
                },
                pressed && s.pressed,
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={s.body}>{site?.name ?? label}</Text>
                {!clear && !!site?.address && (
                  <Text style={s.hint}>{site.address}</Text>
                )}
              </View>
              {active && <Icon name="check" size={18} />}
            </Pressable>
          );
        })}
    </View>
  );
}
