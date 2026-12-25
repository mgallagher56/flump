import { useRef } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";

export interface ShownSectionProps {
  request?: string;
  onShowAt: (y: number) => void;
  children: ReactNode;
  testID?: string;
}

/**
 * Brings a section into view when a link asks for it: once it is laid out, or at once when a fresh
 * request finds it already there.
 */
export function ShownSection({ request, onShowAt, children, testID }: ShownSectionProps) {
  const top = useRef<number | null>(null);
  const show = () => {
    if (request !== undefined && top.current !== null) {
      onShowAt(top.current);
    }
  };
  return (
    <View
      testID={testID}
      onLayout={(e) => {
        top.current = e.nativeEvent.layout.y;
        show();
      }}
    >
      {request === undefined ? null : (
        <View key={request} testID={testID && `${testID}-request`} onLayout={show} />
      )}
      {children}
    </View>
  );
}
