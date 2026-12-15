import { setStatusBarStyle } from "expo-status-bar";
import { Modal, Platform, type ModalProps } from "react-native";

export function AppModal({ onShow, ...props }: ModalProps) {
  return (
    <Modal
      {...props}
      onShow={(event) => {
        // Android gives each dialog its own window, including its status bar.
        if (Platform.OS === "android") setStatusBarStyle("dark");
        onShow?.(event);
      }}
    />
  );
}
