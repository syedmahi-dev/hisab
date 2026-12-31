import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { View } from 'react-native';
import type { StatusNotice } from '../components/StatusIsland';
import { clock, fullDay, money, readable, shortDay } from '../format';
import type { Classifier } from '../classifier';
import { useT } from '../i18n';
import { type CustomCategory, Icon, resolveCategory } from '../icons';
import { EntryTile, titleOf } from '../lists';
import { type AccountBalance, defaultAccountScope, type Entry, KIND_NAMES } from '../parser';
import { iconTone, useColors, WALLET_NAMES } from '../theme';
import { Button, Fact, Money, Panel, Sheet, T, Tap, Toggle, WalletMark } from '../ui';

type Props = {
  entry: Entry;
  customCategories: CustomCategory[];
  classifier?: Classifier;
  loanTag?: string;
  accounts?: AccountBalance[];
  accountLabels?: Record<string, string>;
  defaultAccounts?: Record<string, string>;
  onSelectAccount?: (accountKey: string | null) => void;
  onSetDefaultAccount?: (scope: string, accountKey: string) => void;
  onOpenLoans?: () => void;
  onClassify: () => void;
  onToggleExcluded: (excluded: boolean) => void;
  onNotify?: (notice: Omit<StatusNotice, 'id'>) => void;
  onEdit: () => void;
  onDelete: () => void;
  onClose: () => void;
};

export function EntryDetails({
  entry,
  customCategories,
  classifier,
  loanTag,
  accounts = [],
  accountLabels = {},
  defaultAccounts = {},
  onSelectAccount,
  onSetDefaultAccount,
  onOpenLoans,
  onClassify,
  onToggleExcluded,
  onNotify,
  onEdit,
  onDelete,
  onClose,
}: Props) {
  const c = useColors();
  const str = useT();
  const [copied, setCopied] = useState(false);
  const [sure, setSure] = useState(false);
  const [pickingAccount, setPickingAccount] = useState(false);
  const [rememberDefault, setRememberDefault] = useState(false);
  const category = resolveCategory(entry, customCategories, classifier);
  const walletAccounts = accounts.filter((a) => a.wallet === entry.wallet);
  const accountLabelOf = (key?: string | null) => {
    if (!key) return walletAccounts.length > 1 ? str.unlinkedAccount : WALLET_NAMES[entry.wallet];
    if (accountLabels[key]) return accountLabels[key];
    return walletAccounts.find((a) => a.key === key)?.label ?? entry.bankName ?? WALLET_NAMES[entry.wallet];
  };
  const showAccountPicker = Boolean(onSelectAccount) && (walletAccounts.length > 1 || (!entry.accountKey && walletAccounts.length >= 1));
  const why =
    entry.returnedAt !== null
      ? `This money came back on ${shortDay(entry.returnedAt)}, so it is not counted.`
      : entry.excluded
        ? 'Excluded from totals (self-transfer or pass-through).'
        : !entry.counted
          ? 'This cash came from a cash out, so it is not counted twice.'
          : entry.maybeTwice
            ? 'An SMS shows the same amount on the same day. If it is the same payment, delete this one.'
            : '';
  return (
    <Sheet onClose={onClose}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 4 }}>
        <EntryTile entry={entry} size={54} custom={customCategories} classifier={classifier} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={14} soft>
            {titleOf(entry)}
          </T>
          <Money
            paisa={entry.amount}
            size={31}
            sign={entry.direction === 'in' ? '+ ' : '- '}
            color={entry.returnedAt !== null || entry.excluded ? undefined : entry.direction === 'in' ? c.positive : c.negative}
            strike={entry.returnedAt !== null}
            fit
          />
        </View>
      </View>

      {loanTag && onOpenLoans && (
        <Tap
          label="Open Pabo and Dibo"
          onPress={onOpenLoans}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 14,
            paddingVertical: 11,
            borderRadius: 18,
            backgroundColor: c.infoSoft,
          }}
        >
          <T size={13.5} medium color={c.info}>
            {`Tracked in Pabo & Dibo · ${loanTag}`}
          </T>
          <Icon name="next" size={14} color={c.info} />
        </Tap>
      )}

      {why !== '' && (
        <Panel
          style={{
            padding: 14,
            borderRadius: 20,
            borderColor: 'transparent',
            backgroundColor: entry.returnedAt !== null ? c.infoSoft : entry.maybeTwice ? c.warningSoft : c.fill,
          }}
        >
          <T size={14} color={entry.returnedAt !== null ? c.info : entry.maybeTwice ? c.warning : c.ink}>
            {why}
          </T>
        </Panel>
      )}

      <Panel style={{ paddingHorizontal: 14, borderRadius: 20 }}>
        <Fact first grow label="Name & category">
          <Tap
            label={`Change name or category, currently ${category.name}`}
            onPress={onClassify}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, flexShrink: 1 }}
          >
            <Icon name={category.icon} size={16} color={iconTone(category.icon, c.dark).fg} />
            <T medium right lines={1}>
              {category.name}
            </T>
            <Icon name="next" size={14} color={c.soft} />
          </Tap>
        </Fact>
        {entry.name !== entry.rawName && entry.rawName !== '' && (
          <Fact grow label="Original">
            <T right>{readable(entry.rawName)}</T>
          </Fact>
        )}
        <Fact grow label="Type">
          <T right>
            {entry.kind !== entry.rawKind
              ? `${KIND_NAMES[entry.kind]} (from ${KIND_NAMES[entry.rawKind]})${entry.mlKind ? ' · ML' : ''}`
              : KIND_NAMES[entry.kind] + (entry.manual ? ', added by hand' : '')}
          </T>
        </Fact>
        <Fact grow label="Wallet">
          {showAccountPicker ? (
            <Tap
              label="Change account"
              onPress={() => setPickingAccount((p) => !p)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, flexShrink: 1 }}
            >
              <WalletMark wallet={entry.wallet} />
              <T right color={!entry.accountKey && walletAccounts.length > 1 ? c.warning : c.ink} lines={1}>
                {accountLabelOf(entry.accountKey)}
              </T>
              <Icon name="down" size={14} color={c.soft} />
            </Tap>
          ) : (
            <>
              <WalletMark wallet={entry.wallet} />
              <T right>{accountLabelOf(entry.accountKey)}</T>
            </>
          )}
        </Fact>
        {pickingAccount && showAccountPicker && (
          <View style={{ gap: 8, paddingBottom: 10 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {walletAccounts.map((a) => {
                const selected = entry.accountKey === a.key;
                const scope = defaultAccountScope(a);
                const isDef = defaultAccounts[scope] === a.key;
                return (
                  <Tap
                    key={a.key}
                    label={accountLabels[a.key] || a.label}
                    selected={selected}
                    onPress={() => {
                      onSelectAccount?.(a.key);
                      if (rememberDefault && !a.isCard) {
                        onSetDefaultAccount?.(scope, a.key);
                      }
                      setPickingAccount(false);
                      onNotify?.({
                        kind: 'success',
                        title: accountLabels[a.key] || a.label,
                        subtitle: rememberDefault && !a.isCard ? str.defaultAppAccount : undefined,
                      });
                    }}
                    style={{
                      minHeight: 36,
                      justifyContent: 'center',
                      paddingHorizontal: 12,
                      borderRadius: 99,
                      borderWidth: 1,
                      borderColor: selected ? c.button : c.edge,
                      backgroundColor: selected ? c.button : c.fill,
                    }}
                  >
                    <T size={13} medium={selected} color={selected ? c.onButton : c.ink}>
                      {isDef ? `${accountLabels[a.key] || a.label} · ${str.defaultAppTag}` : (accountLabels[a.key] || a.label)}
                    </T>
                  </Tap>
                );
              })}
            </View>
            {walletAccounts.length > 1 && onSetDefaultAccount && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 2 }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T size={12.5} soft>
                    {str.alwaysUseForApp(WALLET_NAMES[entry.wallet])}
                  </T>
                </View>
                <Toggle
                  label={str.alwaysUseForApp(WALLET_NAMES[entry.wallet])}
                  value={rememberDefault}
                  onChange={setRememberDefault}
                  accent={c.button}
                />
              </View>
            )}
          </View>
        )}
        <Fact grow label="Date">
          <T right>{fullDay(entry.time)}</T>
        </Fact>
        <Fact grow label="Time">
          <T right>{clock(entry.time)}</T>
        </Fact>
        <Fact grow label="Fee">
          <T right>{entry.fee ? money(entry.fee) : 'None'}</T>
        </Fact>
        {entry.note !== '' && (
          <Fact grow label="Note">
            <T right>{entry.note}</T>
          </Fact>
        )}
        {entry.trxId !== '' && (
          <Fact grow label="Transaction ID">
            <Tap
              label="Copy transaction ID"
              onPress={async () => {
                await Clipboard.setStringAsync(entry.trxId);
                setCopied(true);
                onNotify?.({
                  kind: 'success',
                  title: 'Transaction ID copied',
                  subtitle: entry.trxId,
                });
              }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 44, flexShrink: 1 }}
            >
              <T right lines={1} color={copied ? c.positive : c.ink}>
                {copied ? 'Copied' : entry.trxId}
              </T>
              <Icon name={copied ? 'check' : 'copy'} size={18} color={copied ? c.positive : c.ink} />
            </Tap>
          </Fact>
        )}
      </Panel>

      {entry.returnedAt === null && (
        <Panel style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={14.5}>{str.ownTransferTitle}</T>
            <T size={12.5} soft>
              {str.ownTransferDesc}
            </T>
          </View>
          <Toggle
            label={str.ownTransferTitle}
            value={entry.excluded}
            onChange={(next) => {
              onToggleExcluded(next);
              onNotify?.({
                kind: next ? 'info' : 'success',
                title: next ? 'Excluded from totals' : 'Included in totals',
              });
            }}
            accent={c.button}
          />
        </Panel>
      )}

      {entry.sms !== '' && (
        <View style={{ gap: 6 }}>
          <T size={12.5} soft>
            Original SMS
          </T>
          <View style={{ padding: 14, borderRadius: 20, borderTopLeftRadius: 7, backgroundColor: c.bubble }}>
            <T size={13.5}>{entry.sms}</T>
          </View>
        </View>
      )}

      {entry.manual && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button quiet icon="edit" onPress={onEdit}>
              Edit
            </Button>
          </View>
          <View style={{ flex: 1 }}>
            {sure ? (
              <Tap
                label="Yes, delete"
                onPress={onDelete}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 7,
                  minHeight: 52,
                  paddingHorizontal: 18,
                  borderRadius: 26,
                  backgroundColor: c.negative,
                }}
              >
                <Icon name="trash" size={19} color="#FFFFFF" />
                <T size={15.5} medium color="#FFFFFF">
                  Yes, delete
                </T>
              </Tap>
            ) : (
              <Button quiet icon="trash" onPress={() => setSure(true)}>
                Delete
              </Button>
            )}
          </View>
        </View>
      )}
    </Sheet>
  );
}
