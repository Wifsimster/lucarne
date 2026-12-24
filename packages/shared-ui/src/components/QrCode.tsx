import React from 'react';
import { StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { colors, layout, space, ux } from '../theme';

export const QR_COLUMNS = 3;
const QR_SIZE = QR_COLUMNS * layout.grid.column + (QR_COLUMNS - 1) * layout.grid.gutter;

interface QrCodeProps {
  value: string;
  label: string;
}

export default function QrCode({ value, label }: QrCodeProps) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={styles.frame} testID="qr-code">
      <QRCode
        value={value}
        size={ux(QR_SIZE)}
        color={colors.bg}
        backgroundColor={colors.text}
        quietZone={ux(space.sm)}
        ecl="M"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    alignSelf: 'flex-start',
  },
});
