import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Modal, Platform, type ModalProps } from 'react-native';
import { modalClosed, modalClosing, whenNoModalCloses } from '../utils/modalClose';

/**
 * React Native's Modal, which every popup of the app is drawn with. On iOS one opened while another is still closing
 * (a menu giving way to a dialog) waits for it, or it would never show (utils/modalClose)
 */
export default function AppModal(props: ModalProps) {
  return Platform.OS === 'ios' ? <WaitingModal {...props} /> : <Modal {...props} />;
}

function WaitingModal({ visible = true, onDismiss, ...props }: ModalProps) {
  const self = useRef({}).current;
  const [open, setOpen] = useState(false);
  const presented = useRef(false);

  const leave = () => {
    if (!presented.current) return;
    presented.current = false;
    modalClosing(self);
  };
  // Layout effects, so every close of a tap is known before any of the opens below look
  useLayoutEffect(() => {
    if (visible) return;
    leave();
    setOpen(false);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  // Taken off the screen while open, e.g. `{menu && <Sheet />}`: it closes all the same, but can't say when it's gone
  useLayoutEffect(() => leave, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!visible) return;
    return whenNoModalCloses(() => {
      presented.current = true;
      setOpen(true);
    });
  }, [visible]);

  return (
    <Modal
      {...props}
      visible={visible && open}
      onDismiss={() => {
        modalClosed(self);
        onDismiss?.();
      }}
    />
  );
}
