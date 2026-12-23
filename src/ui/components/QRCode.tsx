import qrcode from 'qrcode-generator';
import React, { useMemo } from 'react';
import { Image } from 'react-native';

/** QR code como imagem (com a margem branca que os leitores exigem). */
export function QRCode({ value, size = 180, label }: { value: string; size?: number; label: string }) {
  const uri = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(value);
    qr.make();
    return qr.createDataURL(8, 32);
  }, [value]);
  return <Image source={{ uri }} style={{ width: size, height: size, borderRadius: 8 }} accessibilityLabel={label} />;
}
