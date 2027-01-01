/** 概览：先放欢迎信息和即将上线的模块；数据看板在后续步骤接入 */
import type { Me } from '../lib/api';
import { t } from '../i18n';

const SOON = ['content', 'creators', 'complaints', 'finance', 'ads', 'ops', 'dashboard'];

export function Overview({ me }: { me: Me }) {
  return (
    <section>
      <h2 className="sec-title">{t('overview.hello', { name: me.nickname || me.email })}</h2>
      <p className="muted">{t('overview.intro')}</p>
      <div className="card">
        <div className="card-title">{t('overview.soon')}</div>
        <ul className="plain">
          {SOON.map((k) => <li key={k}>{t(`overview.soon.${k}`)}</li>)}
        </ul>
      </div>
    </section>
  );
}
