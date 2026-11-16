import { useState, type FormEvent } from 'react';
import Modal from '../../../components/Modal';
import Icon from '../../../components/Icon';
import { useT } from '../../../i18n';

export interface BuyerChoiceInput {
  buyerUsername?: string;
  buyerIsSelf?: boolean;
}

interface PurchaseModalProps {
  itemTitle: string;
  busy?: boolean;
  onSubmit: (buyer: BuyerChoiceInput) => void;
  onClose: () => void;
}

export default function PurchaseModal({
  itemTitle,
  busy = false,
  onSubmit,
  onClose,
}: PurchaseModalProps) {
  const { t } = useT();
  const [username, setUsername] = useState('');

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    const value = username.trim();
    if (!value) return;
    onSubmit({ buyerUsername: value });
  }

  return (
    <Modal
      title={t('wishlist.purchaseModalTitle')}
      onClose={onClose}
      busy={busy}
      busyLabel={t('common.saving')}
    >
      <p className="muted" style={{ marginBottom: 14, fontSize: 13.5 }}>
        {t('wishlist.purchaseModalHint', { title: itemTitle })}
      </p>
      <form onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="purchase-username">{t('wishlist.purchaseUsername')}</label>
          <input
            id="purchase-username"
            className="input"
            value={username}
            maxLength={24}
            autoComplete="off"
            placeholder={t('wishlist.purchaseUsernamePlaceholder')}
            onChange={(event) => setUsername(event.target.value)}
          />
        </div>
        <div className="modal-actions">
          <button
            type="button"
            className="btn"
            onClick={() => onSubmit({ buyerIsSelf: true })}
            disabled={busy}
          >
            <Icon name="user" size={14} />
            {t('wishlist.purchaseSelf')}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy || !username.trim()}>
            {busy ? t('common.saving') : t('wishlist.purchaseConfirm')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
