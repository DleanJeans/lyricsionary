import React from 'react';
import Dialog, { DialogButtons, dialogStyles } from './Dialog';
import { Text } from './Text';

interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm: () => void;
  onCancel: () => void;
  destructive?: boolean;
  loading?: boolean;
  /** A third choice between cancel and confirm, e.g. Archive instead of Delete */
  altText?: string;
  onAlt?: () => void;
}

export default function ConfirmDialog({ visible, title, message, confirmText = 'Confirm', cancelText, onConfirm, onCancel, destructive, loading, altText, onAlt }: ConfirmDialogProps) {
  return (
    <Dialog
      visible={visible}
      title={title}
      onClose={onCancel}
      closeOnOutsideTap={false}
      scroll
      footer={
        <DialogButtons
          onCancel={onCancel}
          cancelText={cancelText}
          confirmText={confirmText}
          onConfirm={onConfirm}
          destructive={destructive}
          loading={loading}
          altText={altText}
          onAlt={onAlt}
        />
      }
    >
      <Text style={dialogStyles.message}>{message}</Text>
    </Dialog>
  );
}
