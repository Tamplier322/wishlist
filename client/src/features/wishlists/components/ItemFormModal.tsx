import { useEffect, useRef, useState, type FormEvent } from 'react';
import Icon from '../../../components/Icon';
import Modal from '../../../components/Modal';
import { useDialog } from '../../../components/DialogProvider';
import {
  useAiProductSearchMutation,
  useResolveLinkQuery,
  useUploadImageMutation,
} from '../../../api/baseApi';
import { useT } from '../../../i18n';
import { PRIORITY_KEYS, STATUS_KEYS } from '../../../i18n/labels';
import { detectKind } from '../../../utils/detect-kind';
import { toFormValue } from '../../../utils/item-form';
import { convertAmount, useCurrency } from '../../../utils/currency';
import AiSearchLoader from '../../offers/AiSearchLoader';
import {
  type Category,
  type ItemFormValue,
  type Offer,
  type Priority,
  type WishItem,
  type ItemStatus,
} from '../../../types';

const CURRENCIES = ['USD', 'EUR', 'RUB', 'BYN'] as const;

interface ItemFormModalProps {
  title: string;
  initial?: WishItem | null;
  categories: Category[];
  onSubmit: (value: ItemFormValue) => void;
  onClose: () => void;
  busy?: boolean;
}

export default function ItemFormModal({
  title,
  initial = null,
  categories,
  onSubmit,
  onClose,
  busy = false,
}: ItemFormModalProps) {
  const { t } = useT();
  const { alert: showAlert } = useDialog();
  const { rates } = useCurrency();
  const [value, setValue] = useState<ItemFormValue>(toFormValue(initial));
  const [uploadImage, { isLoading: uploading }] = useUploadImageMutation();
  const fileInputRef = useRef<HTMLInputElement>(null);


  const linkLooksLikeProduct = /^https?:\/\/.+\..+/.test(value.link);
  const [linkToResolve, setLinkToResolve] = useState('');
  useEffect(() => {
    const trimmed = value.link.trim();
    if (!/^https?:\/\/.+\..+/.test(trimmed)) {
      setLinkToResolve('');
      return;
    }
    const timer = window.setTimeout(() => setLinkToResolve(trimmed), 600);
    return () => window.clearTimeout(timer);
  }, [value.link]);

  const { data: resolved, isFetching: resolving } = useResolveLinkQuery(linkToResolve, {
    skip: !linkToResolve,
  });
  const resolvedApplied = useRef<string | null>(null);
  useEffect(() => {
    if (!resolved || resolvedApplied.current === linkToResolve) return;
    resolvedApplied.current = linkToResolve;
    setValue((prev) => ({
      ...prev,
      title: prev.title || resolved.title,
      imageUrl: prev.imageUrl || resolved.imageUrl || '',
      price:
        resolved.currency !== null && resolved.currency !== undefined && resolved.price !== null
          ? (prev.price ?? resolved.price)
          : prev.price,
      currency: resolved.currency ?? prev.currency,
    }));
  }, [resolved, linkToResolve]);

  const [aiOffers, setAiOffers] = useState<Offer[]>([]);
  const [aiUsed, setAiUsed] = useState<boolean | null>(null);
  const [runAiSearch, { isLoading: aiSearching }] = useAiProductSearchMutation();
  const canAiSearch = value.title.trim().length > 1;

  async function handleAiSearch(): Promise<void> {
    const query = value.title.trim();
    if (!query) return;
    try {
      const result = await runAiSearch({
        query,
        kind: detectKind(query, value.categoryId, categories),
      }).unwrap();
      setAiOffers(result.offers);
      setAiUsed(result.ai);
      setValue((prev) => ({
        ...prev,
        imageUrl: prev.imageUrl || result.imageUrl || '',
        price: prev.price ?? result.price,
        currency: prev.price === null && result.price !== null ? result.currency : prev.currency,
        link: prev.link || result.productUrl || '',
      }));
    } catch {
      await showAlert({ title: t('common.errorTitle'), message: t('form.aiError') });
    }
  }

  function update<K extends keyof ItemFormValue>(key: K, val: ItemFormValue[K]): void {
    setValue((prev) => ({ ...prev, [key]: val }));
  }

  function handleCurrencyChange(nextCurrency: string): void {
    setValue((prev) => {
      if (prev.price === null || !Number.isFinite(prev.price)) {
        return { ...prev, currency: nextCurrency };
      }
      const converted = convertAmount(prev.price, prev.currency, nextCurrency, rates);
      return {
        ...prev,
        currency: nextCurrency,
        price: converted !== null ? Math.round(converted * 100) / 100 : prev.price,
      };
    });
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const result = await uploadImage(file).unwrap();
      update('imageUrl', result.url);
    } catch {
      await showAlert({ title: t('common.errorTitle'), message: t('form.uploadError') });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    if (!value.title.trim()) return;
    onSubmit({
      ...value,
      title: value.title.trim(),
      price: value.price !== null && Number.isFinite(value.price) ? value.price : null,

      kind: detectKind(value.title, value.categoryId, categories),
    });
  }

  return (
    <Modal title={title} onClose={onClose} busy={busy} busyLabel={t('common.saving')}>
      <form onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="item-title">{t('form.titleField')} *</label>
          <input
            id="item-title"
            className="input"
            value={value.title}
            onChange={(event) => update('title', event.target.value)}
            placeholder={t('form.titlePlaceholder')}
            autoFocus
            required
          />
        </div>

        <div className="ai-search-row">
          <button
            type="button"
            className={`ai-search-btn ${canAiSearch ? 'ready' : ''}`}
            onClick={handleAiSearch}
            disabled={!canAiSearch || aiSearching}
          >
            <Icon name="sparkles" size={15} />
            {aiSearching ? t('form.aiSearchingShort') : t('form.findOnline')}
          </button>
          <span className="field-hint">{t('form.aiHint')}</span>
        </div>

        <div className="field">
          <label htmlFor="item-desc">{t('form.description')}</label>
          <textarea
            id="item-desc"
            className="textarea"
            value={value.description}
            onChange={(event) => update('description', event.target.value)}
            placeholder={t('form.descriptionPlaceholder')}
          />
        </div>

        <div className="field">
          <label htmlFor="item-category">{t('form.category')}</label>
          <select
            id="item-category"
            className="select"
            value={value.categoryId ?? ''}
            onChange={(event) => update('categoryId', event.target.value || null)}
          >
            <option value="">{t('form.noCategory')}</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="item-price">{t('form.price')}</label>
            <input
              id="item-price"
              type="number"
              step="0.01"
              min="0"
              className="input"
              value={value.price ?? ''}
              onChange={(event) =>
                update('price', event.target.value === '' ? null : Number(event.target.value))
              }
              placeholder={t('form.pricePlaceholder')}
            />
          </div>
          <div className="field">
            <label htmlFor="item-currency">{t('form.currency')}</label>
            <select
              id="item-currency"
              className="select"
              value={value.currency}
              onChange={(event) => handleCurrencyChange(event.target.value)}
            >
              {CURRENCIES.map((currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor="item-link">{t('form.link')}</label>
          <input
            id="item-link"
            className="input"
            value={value.link}
            onChange={(event) => update('link', event.target.value)}
            placeholder={t('form.linkPlaceholder')}
          />
          {linkLooksLikeProduct && (resolving || linkToResolve !== value.link.trim()) ? (
            <p className="field-hint">{t('form.resolving')}</p>
          ) : (
            <p className="field-hint">{t('form.linkHint')}</p>
          )}
        </div>

        {aiSearching && <AiSearchLoader />}

        {!aiSearching && aiOffers.length > 0 && (
          <div className="ai-offers">
            <div className="ai-offers-head">
              <Icon name="cart" size={14} />
              <span>{t('form.aiOffersTitle')}</span>
              {aiUsed !== null && (
                <span className="badge">{aiUsed ? t('form.aiBadge') : t('form.aiFallback')}</span>
              )}
              <span className="offers-count">{t('form.aiFound', { count: aiOffers.length })}</span>
            </div>
            {aiOffers.map((offer) => (
              <a
                key={offer.id}
                className="offer-row"
                href={offer.url}
                target="_blank"
                rel="noreferrer"
              >
                <div className="offer-thumb" aria-hidden>
                  {offer.imageUrl ? (
                    <img src={offer.imageUrl} alt="" loading="lazy" />
                  ) : (
                    <Icon name="cart" size={16} />
                  )}
                </div>
                <div className="offer-body">
                  <div className="offer-title">{offer.title}</div>
                  <div className="offer-meta">
                    <span className="offer-provider">{offer.provider}</span>
                  </div>
                </div>
                <div className="offer-price-col">
                  {offer.price !== null ? (
                    <span className="wish-price">
                      {offer.price} {offer.currency}
                    </span>
                  ) : (
                    <span className="faint">{t('offers.noPrice')}</span>
                  )}
                  <span className="offer-open">
                    {t('offers.open')} <Icon name="external" size={11} />
                  </span>
                </div>
              </a>
            ))}
          </div>
        )}

        <div className="field">
          <label htmlFor="item-image">{t('form.image')}</label>
          <input
            id="item-image"
            className="input"
            value={value.imageUrl}
            onChange={(event) => update('imageUrl', event.target.value)}
            placeholder={t('form.imagePlaceholder')}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handleFileChange}
              style={{ display: 'none' }}
            />
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
            >
              <Icon name="upload" size={14} />
              {uploading ? t('form.uploading') : t('form.upload')}
            </button>
            {value.imageUrl && <img src={value.imageUrl} alt="" style={{ height: 40, borderRadius: 8 }} />}
            <span className="faint">{t('form.uploadHint')}</span>
          </div>
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="item-priority">{t('form.priority')}</label>
            <select
              id="item-priority"
              className="select"
              value={value.priority}
              onChange={(event) => update('priority', event.target.value as Priority)}
            >
              {(['low', 'medium', 'high'] as Priority[]).map((priority) => (
                <option key={priority} value={priority}>
                  {t(PRIORITY_KEYS[priority])}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="item-status">{t('form.status')}</label>
            <select
              id="item-status"
              className="select"
              value={value.status}
              onChange={(event) => update('status', event.target.value as ItemStatus)}
            >
              {(['wanted', 'reserved', 'purchased'] as ItemStatus[]).map((status) => (
                <option key={status} value={status}>
                  {t(STATUS_KEYS[status])}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <Icon name="check" size={15} />
            {busy ? t('common.saving') : t('common.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
