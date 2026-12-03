window.__ModuleLoader__.load({
  id: 'dsh-searchfetch-lite',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    'use strict'

    const React = require('react')
    const {
      SettingsForm,
      SettingsSecretField,
      SettingsValueField,
      SettingsFormModel,
      settingsTextField,
    } = require('@deepseek-ai/dsh-client-ui-primitives')

    const PKG = 'dsh-searchfetch-lite'
    const ENTRY_ID = 'searchfetch-lite'
    const LOCALE_NS = 'searchfetchLite'
    const MAX_TIMEOUT_MS = 2_147_483_647
    const SECRET_KEYS = ['tinyfishApiKey', 'tavilyApiKey', 'firecrawlApiKey', 'cloudflareApiToken']

    const zh = {
      heading: '后端凭据与参数',
      tinyfishApiKey: 'TinyFish API Key',
      tinyfishHint: '用于 TinySearch 与 TinyFetch。留空并保存可保持已存密钥不变。',
      tavilyApiKey: 'Tavily API Key',
      tavilyHint: '用于 Tavily Search 与 Extract。留空并保存可保持已存密钥不变。',
      firecrawlApiKey: 'Firecrawl API Key',
      firecrawlHint: '用于 Firecrawl v2 Search 与 Scrape。留空并保存可保持已存密钥不变。',
      cloudflareAccountId: 'Cloudflare Account ID',
      cloudflareAccountIdHint: 'Cloudflare Browser Run 账户 ID（需与下方 Token 成对配置）。',
      cloudflareApiToken: 'Cloudflare API Token',
      cloudflareTokenHint: '需具备 Browser Rendering: Edit 权限。仅支持 fetch。',
      maxBodyChars: 'Fetch 正文上限（字符）',
      maxBodyCharsHint: '单页抓取返回的 Markdown 最大字符数，默认 100000。',
      timeoutMs: '请求超时（毫秒）',
      timeoutMsHint: '单次搜索或抓取的超时上限，默认 60000。',
      configured: '已配置',
      unconfigured: '未配置',
      clear: '清除',
      overridden: '已覆盖',
      reset: '恢复默认',
      readOnly: '当前配置为只读。',
      unavailable: '插件当前未运行，启用后即可配置。',
      save: '保存',
      saving: '保存中…',
      saveFailed: '保存未生效，请检查输入后重试。',
      invalidNumber: '请输入正数（超时上限不超过 2147483647），留空恢复默认。',
    }

    const en = {
      heading: 'API Keys & Limits',
      tinyfishApiKey: 'TinyFish API Key',
      tinyfishHint: 'Used for TinySearch and TinyFetch. Leave blank to keep existing key.',
      tavilyApiKey: 'Tavily API Key',
      tavilyHint: 'Used for Tavily Search and Extract. Leave blank to keep existing key.',
      firecrawlApiKey: 'Firecrawl API Key',
      firecrawlHint: 'Used for Firecrawl v2 Search and Scrape. Leave blank to keep existing key.',
      cloudflareAccountId: 'Cloudflare Account ID',
      cloudflareAccountIdHint: 'Required together with the API Token for Cloudflare Browser Run fetch.',
      cloudflareApiToken: 'Cloudflare API Token',
      cloudflareTokenHint: 'Token with Browser Rendering: Edit permission (fetch only).',
      maxBodyChars: 'Fetch max body chars',
      maxBodyCharsHint: 'Maximum Markdown characters returned per fetch (default 100000).',
      timeoutMs: 'Request timeout (ms)',
      timeoutMsHint: 'Per-request timeout in milliseconds (default 60000).',
      configured: 'Configured',
      unconfigured: 'Not set',
      clear: 'Clear',
      overridden: 'Overridden',
      reset: 'Reset',
      readOnly: 'Settings are read-only in this deployment.',
      unavailable: 'Plugin is not running; enable it to configure.',
      save: 'Save',
      saving: 'Saving…',
      saveFailed: 'Deployment rejected these values; please review and retry.',
      invalidNumber: 'Enter a positive number (timeout <= 2147483647), or leave blank for default.',
    }

    function positiveNumberField(field, max = Infinity) {
      return {
        field,
        format: value => typeof value === 'number' ? String(value) : '',
        parse: (text) => {
          const trimmed = text.trim()
          if (trimmed === '') return { kind: 'clear' }
          const parsed = Number(trimmed)
          return Number.isFinite(parsed) && parsed > 0 && parsed <= max
            ? { kind: 'set', value: parsed }
            : undefined
        },
      }
    }

    function formLabels(t) {
      return {
        unavailable: t('unavailable'),
        readOnly: t('readOnly'),
        saveFailed: t('saveFailed'),
        save: t('save'),
        saving: t('saving'),
      }
    }

    function createController(scope, describe) {
      let clearing = null
      const model = new SettingsFormModel(
        scope,
        [
          settingsTextField('cloudflareAccountId'),
          positiveNumberField('maxBodyChars'),
          positiveNumberField('timeoutMs', MAX_TIMEOUT_MS),
        ],
        SECRET_KEYS.map(field => ({
          field,
          write: value => scope.mutate([{ op: 'set', path: [field], value }]),
        })),
      )

      const project = () => {
        const nsView = describe.getSnapshot().view?.namespaces?.find(n => n.ns === ENTRY_ID)
        const secrets = {}
        for (const k of SECRET_KEYS) {
          secrets[k] = Boolean(nsView?.secrets?.find(s => s.path.length === 1 && s.path[0] === k)?.set)
        }
        return {
          ...model.shell(),
          clearing,
          secrets,
          tinyfishApiKey: model.field('tinyfishApiKey'),
          tavilyApiKey: model.field('tavilyApiKey'),
          firecrawlApiKey: model.field('firecrawlApiKey'),
          cloudflareAccountId: model.field('cloudflareAccountId'),
          cloudflareApiToken: model.field('cloudflareApiToken'),
          maxBodyChars: model.field('maxBodyChars'),
          timeoutMs: model.field('timeoutMs'),
        }
      }

      const store = model.bind(project)
      const sync = () => { store.set(project()) }
      const unsubDescribe = describe.subscribe(sync)

      const clearSecret = async (field) => {
        if (clearing !== null) return
        clearing = field
        sync()
        try {
          await scope.mutate([{ op: 'unset', path: [field] }])
        } finally {
          clearing = null
          sync()
        }
      }

      return {
        hooks: { searchfetchForm: store },
        ...model.actions(),
        clearSecret,
        dispose() {
          unsubDescribe()
          model.dispose()
        },
      }
    }

    function secretHint(hintText, configured, disabled, onClear, t) {
      if (!configured || disabled) return hintText
      return React.createElement(
        React.Fragment,
        null,
        hintText,
        React.createElement('button', {
          type: 'button',
          onClick: onClear,
          style: {
            marginLeft: '8px',
            padding: 0,
            border: 'none',
            background: 'none',
            font: 'inherit',
            color: 'var(--dsw-alias-label-secondary)',
            textDecoration: 'underline',
            cursor: 'pointer',
          },
        }, t('clear')),
      )
    }

    function ConfigPanel(props) {
      const { t } = props
      const state = props.useSearchfetchForm(s => s)
      const disabled = !state.writable || state.saving || state.clearing !== null
      const secretSpecs = [
        ['tinyfishApiKey', 'tinyfishHint'],
        ['tavilyApiKey', 'tavilyHint'],
        ['firecrawlApiKey', 'firecrawlHint'],
      ]

      return React.createElement(
        'div',
        null,
        React.createElement('h4', {
          style: { margin: '0 0 8px', fontSize: '14px', lineHeight: '20px', fontWeight: 500 },
        }, t('heading')),
        React.createElement(
          SettingsForm,
          { labels: formLabels(t), state, onSave: props.save, onDiscard: props.discard },
          ...secretSpecs.map(([field, hintKey]) => {
            const configured = state.secrets[field]
            return React.createElement(SettingsSecretField, {
              key: field,
              id: `plugin-config-sf-${field}`,
              label: t(field),
              hint: secretHint(t(hintKey), configured, disabled, () => { void props.clearSecret(field) }, t),
              text: state[field].text,
              disabled,
              configured,
              stateLabel: configured ? t('configured') : t('unconfigured'),
              onEdit: (text) => { props.edit(field, text) },
            })
          }),
          React.createElement(SettingsValueField, {
            id: 'plugin-config-sf-cloudflareAccountId',
            label: t('cloudflareAccountId'),
            hint: t('cloudflareAccountIdHint'),
            overriddenLabel: t('overridden'),
            resetLabel: t('reset'),
            invalidLabel: '',
            disabled,
            ...state.cloudflareAccountId,
            onEdit: (text) => { props.edit('cloudflareAccountId', text) },
            onReset: () => { props.resetField('cloudflareAccountId') },
          }),
          React.createElement(SettingsSecretField, {
            id: 'plugin-config-sf-cloudflareApiToken',
            label: t('cloudflareApiToken'),
            hint: secretHint(
              t('cloudflareTokenHint'),
              state.secrets.cloudflareApiToken,
              disabled,
              () => { void props.clearSecret('cloudflareApiToken') },
              t,
            ),
            text: state.cloudflareApiToken.text,
            disabled,
            configured: state.secrets.cloudflareApiToken,
            stateLabel: state.secrets.cloudflareApiToken ? t('configured') : t('unconfigured'),
            onEdit: (text) => { props.edit('cloudflareApiToken', text) },
          }),
          React.createElement(SettingsValueField, {
            id: 'plugin-config-sf-maxBodyChars',
            label: t('maxBodyChars'),
            hint: t('maxBodyCharsHint'),
            overriddenLabel: t('overridden'),
            resetLabel: t('reset'),
            invalidLabel: t('invalidNumber'),
            numeric: true,
            disabled,
            ...state.maxBodyChars,
            onEdit: (text) => { props.edit('maxBodyChars', text) },
            onReset: () => { props.resetField('maxBodyChars') },
          }),
          React.createElement(SettingsValueField, {
            id: 'plugin-config-sf-timeoutMs',
            label: t('timeoutMs'),
            hint: t('timeoutMsHint'),
            overriddenLabel: t('overridden'),
            resetLabel: t('reset'),
            invalidLabel: t('invalidNumber'),
            numeric: true,
            disabled,
            ...state.timeoutMs,
            onEdit: (text) => { props.edit('timeoutMs', text) },
            onReset: () => { props.resetField('timeoutMs') },
          }),
        ),
      )
    }

    exports.inject = ['slots', 'locale', 'configForms']
    exports.apply = function apply(ctx) {
      ctx.effect(() => ctx.locale.register(LOCALE_NS, { zh, en }), 'searchfetch-lite: locales')
      const controller = createController(ctx.configForms.get(ENTRY_ID), ctx.configForms.describe())
      ctx.effect(() => () => { controller.dispose() }, 'searchfetch-lite: config form')
      ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
        name: 'plugins.bundle.config',
        key: PKG,
        locale: LOCALE_NS,
        inject: () => ({
          hooks: controller.hooks,
          edit: controller.edit,
          resetField: controller.resetField,
          save: controller.save,
          discard: controller.discard,
          clearSecret: controller.clearSecret,
        }),
      }, ConfigPanel))
    }

    return module.exports
  },
})
