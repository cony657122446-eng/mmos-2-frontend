import { loadHr, updateHrWorkspace, beijingToday } from './hrWorkspace.js';
import { loadRenewals } from './hrRenewals.js';
import { dateValid, nextDay } from './hrPersonnelContracts.js';

export const CONTRACT_CENTER_KEY = 'mmos.contract.center.v1';
export const MAX_BATCH_ITEMS = 100;
export const ALLOWED_BATCH_ENTRIES = ['ONBOARDING_LIST', 'RENEWAL_LIST', 'CONTRACT_MANAGEMENT'];

export const ENTRY_SOURCE_LABELS = {
  ONBOARDING_LIST: '入职清单',
  RENEWAL_LIST: '续签列表',
  CONTRACT_MANAGEMENT: '人员合同管理',
};

export const SCENE_LABELS = {
  ONBOARDING: '入职场景',
  RENEWAL: '续签场景',
  CONVERSION: '转正场景（预留）',
  SUPPLEMENT: '补充协议（预留）',
};

export const TRIGGER_MODE_LABELS = {
  AUTO_DISPATCH: '资料齐全自动发',
  MANUAL_CONFIRM: '预匹配待 HR 确认发',
};

export const PAY_UNIT_LABELS = {
  '': '不限',
  MONTHLY: '月薪（元/月）',
  DAILY: '日薪（元/天）',
  HOURLY: '时薪（元/时）',
};

export const TEMPLATE_STATUS_LABELS = {
  DRAFT: '草稿',
  PUBLISHED: '已完成可用',
  DISABLED: '已停用',
};

export const BATCH_ITEM_STATUS_LABELS = {
  QUEUED: '排队中',
  RENDERING: '渲染转PDF中',
  SENT_TO_FADADA: '已发法大大（待员工签署）',
  SIGNED: '已签署并归档',
  FAILED: '发送失败',
  NEEDS_REVIEW: '异常待人工核对',
  SKIPPED: '已跳过',
};

export const DEFAULT_SIGN_ANCHORS = {
  corp_seal: { label: '企业公章', keyword: '甲方（公章）：', match_mode: 'all', offset_x: 90, offset_y: 0, fieldType: 'corp_seal', orderNo: 2 },
  person_sign: { label: '员工签字', keyword: '乙方（签字）：', match_mode: 'all', offset_x: 90, offset_y: 0, fieldType: 'person_sign', orderNo: 1 },
  corp_date: { label: '甲方签署日期', keyword: '甲方签署日期：', match_mode: 'all', offset_x: 95, offset_y: 0, fieldType: 'date_sign', orderNo: 2 },
  person_date: { label: '乙方签署日期', keyword: '乙方签署日期：', match_mode: 'all', offset_x: 95, offset_y: 0, fieldType: 'date_sign', orderNo: 1 },
};

export const DEFAULT_CROSS_PAGE_CONFIG = { position_y_ratio: 0.5, page_range: 'all' };

export const CONTRACT_VARIABLE_REGISTRY = [
  { key: '公司名称', group: '甲方主体', source: 'system', required: true, description: '签约主体公司全称（person.company.name）', format: '文本', mockValue: '重庆沐晨人工智能科技有限公司' },
  { key: '法定代表人', group: '甲方主体', source: 'system', required: true, description: '签约主体电子签配置中的法定代表人', format: '文本', mockValue: '陆宇浩' },
  { key: '公司注册地址', group: '甲方主体', source: 'system', required: true, description: '签约主体电子签配置中的公司注册地址', format: '文本', mockValue: '重庆市渝中区新华路388号汉国中心A座18层' },

  { key: '员工姓名', group: '员工信息', source: 'system', required: true, description: '员工真实姓名（person.name）', format: '文本', mockValue: '林悦' },
  { key: '员工编号', group: '员工信息', source: 'system', required: true, description: 'MMOS 员工编号（person.employee_no）', format: '文本', mockValue: 'MCE00001831' },
  { key: '手机号', group: '员工信息', source: 'system', required: true, description: '已核验手机号（用于法大大短信实名签）', format: '11位手机号', mockValue: '13800138831' },
  { key: '身份证号', group: '员工信息', source: 'system', required: true, description: '入职资料表/证件档案已核验证件号', format: '证件号', mockValue: '500103199906154321' },
  { key: '通讯地址', group: '员工信息', source: 'system', required: true, description: '入职资料表已核验联系地址', format: '文本', mockValue: '重庆市南岸区学府大道66号' },

  { key: '岗位名称', group: '任职信息', source: 'system', required: true, description: '所属岗位名称（person.position.name）', format: '文本', mockValue: '数据标注员' },
  { key: '所属部门', group: '任职信息', source: 'system', required: true, description: '所属部门名称（person.organization.name）', format: '文本', mockValue: '通用评测交付线' },
  { key: '工作地点', group: '任职信息', source: 'system', required: true, description: '工作地点名称（work_location_ref）', format: '文本', mockValue: '渝-汉国中心' },
  { key: '入职日期', group: '任职信息', source: 'system', required: true, description: '入职准备页确认入职日期', format: 'YYYY年MM月DD日', mockValue: '2026年12月15日' },

  { key: '合同年限', group: '合同期限', source: 'computed', required: true, description: '模板默认年限推算，发前可改（整数或1位小数）', format: '数字（年）', mockValue: '3', editable: true },
  { key: '合同开始日期', group: '合同期限', source: 'computed', required: true, description: '入职默认入职日期；续签默认原合同到期次日，发前可改', format: 'YYYY年MM月DD日', mockValue: '2026年12月15日', editable: true },
  { key: '合同结束日期', group: '合同期限', source: 'computed', required: true, description: 'add_years(开始日期, 合同年限) - 1天，改年限或开始日自动重算', format: 'YYYY年MM月DD日', mockValue: '2029年12月14日', editable: true },
  { key: '试用期月数', group: '合同期限', source: 'computed', required: false, description: '模板默认试用期月数，支持0，发前可改', format: '整数（月）', mockValue: '3', editable: true },
  { key: '试用期开始日期', group: '合同期限', source: 'computed', required: false, description: '默认等于合同开始日期', format: 'YYYY年MM月DD日', mockValue: '2026年12月15日', editable: true },
  { key: '试用期结束日期', group: '合同期限', source: 'computed', required: false, description: 'add_months(试用期开始日期, 试用期月数) - 1天', format: 'YYYY年MM月DD日', mockValue: '2027年03月14日', editable: true },

  { key: '转正基本工资', group: '薪酬结构', source: 'computed', required: true, description: '转正 P+A+M 合计（Offer 审批通过表）', format: '整数去.00，小数留分', mockValue: '8500', editable: true },
  { key: '试用期基本工资', group: '薪酬结构', source: 'computed', required: false, description: '试用期 P+A+M 合计（Offer 审批通过表）', format: '整数去.00，小数留分', mockValue: '6800', editable: true },
  { key: '试用期基本工资大写', group: '薪酬结构', source: 'computed', required: false, description: '对试用期基本工资自动转换中文财务大写', format: '人民币大写', mockValue: '陆仟捌佰元整' },
  { key: 'P基础底薪', group: '薪酬结构', source: 'system', required: false, description: 'Offer 审批表转正基础底薪（P）', format: '金额（/按0）', mockValue: '7000', emptyDisplayConfigurable: true, editable: true },
  { key: 'A能力补贴', group: '薪酬结构', source: 'system', required: false, description: 'Offer 审批表转正能力补贴（A）', format: '金额（/可输出0或/）', mockValue: '0', emptyDisplayConfigurable: true, editable: true },
  { key: 'M管理责任补贴', group: '薪酬结构', source: 'system', required: false, description: 'Offer 审批表转正管理责任补贴（M）', format: '金额（/按0）', mockValue: '1500', emptyDisplayConfigurable: true, editable: true },
  { key: '日薪', group: '薪酬结构', source: 'system', required: false, description: '实习生/兼职按日薪取值（Offer/续签快照）', format: '金额（元/天）', mockValue: '180', editable: true },
  { key: '时薪', group: '薪酬结构', source: 'system', required: false, description: '兼职按时薪取值', format: '金额（元/时）', mockValue: '35', editable: true },

  { key: '全职勾选', group: '用工勾选', source: 'computed', required: false, description: '按用工类型自动输出 ☑ 或 ☐', format: '☑ / ☐', mockValue: '☑' },
  { key: '实习勾选', group: '用工勾选', source: 'computed', required: false, description: '按用工类型自动输出 ☑ 或 ☐', format: '☑ / ☐', mockValue: '☐' },
  { key: '兼职勾选', group: '用工勾选', source: 'computed', required: false, description: '按用工类型自动输出 ☑ 或 ☐', format: '☑ / ☐', mockValue: '☐' },
  { key: '劳务勾选', group: '用工勾选', source: 'computed', required: false, description: '按用工类型自动输出 ☑ 或 ☐', format: '☑ / ☐', mockValue: '☐' },
];

export const VARIABLE_BY_KEY = Object.fromEntries(CONTRACT_VARIABLE_REGISTRY.map(item => [item.key, item]));

const clone = value => JSON.parse(JSON.stringify(value));
const text = value => String(value ?? '').trim();
const makeId = prefix => `${prefix}-${globalThis.crypto?.randomUUID?.()?.slice(0, 8) || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`}`;

function simpleHash(input) {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

// ---------------------------------------------------------------------------
// 1. Formatting, Chinese Currency Uppercase, Date Calculation
// ---------------------------------------------------------------------------

export function formatMoney(value) {
  if (value === null || value === undefined || value === '') return '';
  const num = Number(value);
  if (!Number.isFinite(num)) return '';
  const cents = Math.round(num * 100);
  if (cents % 100 === 0) return String(cents / 100);
  if (cents % 10 === 0) return (cents / 100).toFixed(1);
  return (cents / 100).toFixed(2);
}

export function toChineseCurrencyUpper(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return '';
  const digits = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖'];
  const smallUnits = ['', '拾', '佰', '仟'];
  const bigUnits = ['', '万', '亿', '兆'];
  const totalCents = Math.round(num * 100);
  if (totalCents === 0) return '零元整';

  const integerPart = Math.floor(totalCents / 100);
  const jiao = Math.floor((totalCents % 100) / 10);
  const fen = totalCents % 10;

  let intStr = '';
  if (integerPart > 0) {
    const groups = [];
    let rest = integerPart;
    while (rest > 0) {
      groups.push(rest % 10000);
      rest = Math.floor(rest / 10000);
    }
    let needZero = false;
    for (let g = groups.length - 1; g >= 0; g -= 1) {
      const val = groups[g];
      if (val === 0) {
        needZero = intStr.length > 0;
        continue;
      }
      if (needZero) {
        intStr += '零';
        needZero = false;
      } else if (intStr.length > 0 && val < 1000) {
        intStr += '零';
      }
      let groupStr = '';
      let zeroPending = false;
      for (let pos = 3; pos >= 0; pos -= 1) {
        const d = Math.floor(val / 10 ** pos) % 10;
        if (d === 0) {
          if (groupStr.length > 0) zeroPending = true;
        } else {
          if (zeroPending) {
            groupStr += '零';
            zeroPending = false;
          }
          groupStr += digits[d] + smallUnits[pos];
        }
      }
      intStr += groupStr + bigUnits[g];
    }
    intStr += '元';
  }

  let decStr = '';
  if (jiao === 0 && fen === 0) {
    decStr = '整';
  } else {
    if (jiao > 0) {
      decStr += `${digits[jiao]}角`;
    } else if (integerPart > 0) {
      decStr += '零';
    }
    if (fen > 0) decStr += `${digits[fen]}分`;
  }
  return intStr + decStr;
}

export function formatChineseDate(ymd) {
  if (!ymd) return '';
  if (/^\d{4}年\d{2}月\d{2}日$/.test(ymd)) return ymd;
  if (!dateValid(ymd)) return ymd;
  const [y, m, d] = ymd.split('-');
  return `${y}年${m}月${d}日`;
}

export function parseToIsoDate(input) {
  const s = text(input);
  if (!s) return '';
  if (dateValid(s)) return s;
  const match = s.match(/^(\d{4})年(\d{1,2})月(\d{1,2})日$/);
  if (match) {
    const iso = `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
    return dateValid(iso) ? iso : '';
  }
  return '';
}

export function addMonthsIso(ymd, months) {
  if (!dateValid(ymd)) return '';
  const mCount = Math.round(Number(months));
  if (!Number.isFinite(mCount)) return '';
  const [y, m, d] = ymd.split('-').map(Number);
  const totalMonths = (y * 12 + (m - 1)) + mCount;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12 + 1;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  const clampedDay = Math.min(d, lastDay);
  return `${String(targetYear).padStart(4, '0')}-${String(targetMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export function addYearsIso(ymd, years) {
  const numYears = Number(years);
  if (!dateValid(ymd) || !Number.isFinite(numYears) || numYears <= 0) return '';
  const wholeMonths = Math.round(numYears * 12);
  return addMonthsIso(ymd, wholeMonths);
}

export function computeContractDates({ startDate, contractYears = 3, probationMonths = 3 }) {
  const startIso = parseToIsoDate(startDate);
  if (!startIso) {
    return { startIso: '', endIso: '', probationStartIso: '', probationEndIso: '', startCn: '', endCn: '', probationStartCn: '', probationEndCn: '' };
  }
  const years = Number(contractYears);
  const probMonths = Number(probationMonths ?? 0);
  const endPlusOne = years > 0 ? addYearsIso(startIso, years) : '';
  const endIso = endPlusOne ? nextDay(endPlusOne, -1) : '';
  const probationStartIso = probMonths > 0 ? startIso : '';
  const probEndPlusOne = probMonths > 0 ? addMonthsIso(startIso, probMonths) : '';
  const probationEndIso = probEndPlusOne ? nextDay(probEndPlusOne, -1) : '';
  return {
    startIso,
    endIso,
    probationStartIso,
    probationEndIso,
    startCn: formatChineseDate(startIso),
    endCn: formatChineseDate(endIso),
    probationStartCn: formatChineseDate(probationStartIso),
    probationEndCn: formatChineseDate(probationEndIso),
  };
}

// ---------------------------------------------------------------------------
// 2. Feishu Offer Approval Table (tblY0I2ZMgD6XbQ8) Cleaning & P+A+M Engine
// ---------------------------------------------------------------------------

function cleanNumericField(raw, fieldLabel) {
  const s = text(raw);
  if (!s || s === '/') return { ok: true, value: 0, wasSlash: s === '/', raw: s };
  if (!/^\d+(\.\d{1,2})?$/.test(s)) {
    return { ok: false, value: null, error: `${fieldLabel}含非数字内容「${s}」（salary_parse_error）`, raw: s };
  }
  return { ok: true, value: Number(s), wasSlash: false, raw: s };
}

export function parseOfferCompensation(record) {
  if (!record) return { eligible: false, reason: '未匹配到飞书 Offer 审批记录', errors: [] };
  const approval = text(record.approvalStatus);
  if (approval !== '通过') {
    return {
      eligible: false,
      reason: `Offer 审批情况为「${approval || '未知'}」，须严格为「通过」才可作为薪资依据`,
      approvalStatus: approval,
      errors: [],
    };
  }
  const fields = [
    ['regularP', record.regularP, '转正基础底薪（P）'],
    ['regularA', record.regularA, '转正能力补贴（A）'],
    ['regularM', record.regularM, '转正管理责任补贴（M）'],
    ['probationP', record.probationP, '试用期基础底薪（P）'],
    ['probationA', record.probationA, '试用期能力补贴（A）'],
    ['probationM', record.probationM, '试用期管理责任补贴（M）'],
  ];
  const parsed = {};
  const errors = [];
  for (const [key, raw, label] of fields) {
    const res = cleanNumericField(raw, label);
    parsed[key] = res;
    if (!res.ok) errors.push(res.error);
  }
  if (errors.length) {
    return {
      eligible: true,
      valid: false,
      errorCode: 'salary_parse_error',
      errors,
      approvalStatus: approval,
      raw: clone(record),
    };
  }
  const regularTotal = Math.round((parsed.regularP.value + parsed.regularA.value + parsed.regularM.value) * 100) / 100;
  const probationTotal = Math.round((parsed.probationP.value + parsed.probationA.value + parsed.probationM.value) * 100) / 100;

  let payUnit = record.payUnit || '';
  if (!payUnit) {
    const hint = `${record.probationSalaryText || ''} ${record.regularSalaryText || ''}`;
    if (hint.includes('元/天') || hint.includes('/天')) payUnit = 'DAILY';
    else if (hint.includes('元/小时') || hint.includes('/小时') || hint.includes('/时')) payUnit = 'HOURLY';
    else payUnit = 'MONTHLY';
  }
  const dailyClean = record.dailyPay != null ? cleanNumericField(record.dailyPay, '日薪') : null;
  const hourlyClean = record.hourlyPay != null ? cleanNumericField(record.hourlyPay, '时薪') : null;

  return {
    eligible: true,
    valid: true,
    approvalStatus: approval,
    recruitmentNo: text(record.recruitmentNo),
    department: text(record.department),
    jobNature: text(record.jobNature),
    positionInfo: text(record.positionInfo),
    jobTitle: text(record.jobTitle),
    grade: text(record.grade),
    payUnit,
    regularP: parsed.regularP.value,
    regularA: parsed.regularA.value,
    regularM: parsed.regularM.value,
    regularAWasSlash: parsed.regularA.wasSlash,
    regularPWasSlash: parsed.regularP.wasSlash,
    regularMWasSlash: parsed.regularM.wasSlash,
    regularTotal,
    probationP: parsed.probationP.value,
    probationA: parsed.probationA.value,
    probationM: parsed.probationM.value,
    probationTotal,
    probationTotalUpper: probationTotal > 0 ? toChineseCurrencyUpper(probationTotal) : '',
    bonusV: text(record.bonusV),
    dailyPay: dailyClean?.ok && dailyClean.value > 0 ? dailyClean.value : (payUnit === 'DAILY' && regularTotal > 0 ? regularTotal : null),
    hourlyPay: hourlyClean?.ok && hourlyClean.value > 0 ? hourlyClean.value : null,
    createdAt: record.createdAt || '',
    errors: [],
  };
}

export function selectLatestApprovedOffer(offers, recruitmentNo) {
  const key = text(recruitmentNo);
  if (!key) return { offer: null, parsed: null, warning: '' };
  const matched = (offers || []).filter(item => text(item.recruitmentNo) === key);
  const approved = matched.filter(item => text(item.approvalStatus) === '通过').sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  if (!approved.length) {
    const latestAny = matched.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))[0];
    return {
      offer: latestAny || null,
      parsed: latestAny ? parseOfferCompensation(latestAny) : null,
      warning: '',
    };
  }
  return {
    offer: approved[0],
    parsed: parseOfferCompensation(approved[0]),
    warning: approved.length > 1 ? `同招聘编号 ${key} 存在 ${approved.length} 条审批通过记录，已自动取最新创建日期（${approved[0].createdAt}）` : '',
  };
}

// ---------------------------------------------------------------------------
// 3. Word (.docx) 5-Step Security Inspection & Placeholder/Anchor Scanner
// ---------------------------------------------------------------------------

export const SAMPLE_DOCX_PRESETS = [
  {
    id: 'sample-ft-labor',
    label: '正常样例：全职劳动合同（含8附件，8页）',
    fileName: '重庆沐晨-全职劳动合同（含8附件）_v2026.docx',
    sizeBytes: 184320,
    pageCount: 8,
    hasVba: false,
    textContent: `劳动合同书（含保密、竞业、薪酬确认等8份附件）
甲方（用人单位）：{{公司名称}}
法定代表人：{{法定代表人}}    注册地址：{{公司注册地址}}
乙方（劳动者）：{{员工姓名}}    员工编号：{{员工编号}}
身份证号：{{身份证号}}    手机号：{{手机号}}
通讯地址：{{通讯地址}}
用工类型：{{全职勾选}}全职  {{实习勾选}}实习  {{兼职勾选}}兼职  {{劳务勾选}}劳务
一、任职信息：乙方担任{{岗位名称}}（{{所属部门}}），工作地点为{{工作地点}}，入职日期{{入职日期}}。
二、合同期限：固定期限 {{合同年限}} 年，自 {{合同开始日期}} 起至 {{合同结束日期}} 止；试用期 {{试用期月数}} 个月，自 {{试用期开始日期}} 起至 {{试用期结束日期}} 止。
三、薪酬约定：转正基本工资 {{转正基本工资}} 元/月（其中基础底薪P：{{P基础底薪}} 元，能力补贴A：{{A能力补贴}} 元，管理责任补贴M：{{M管理责任补贴}} 元）；试用期基本工资 {{试用期基本工资}} 元/月（大写：{{试用期基本工资大写}}）。
---
甲方（公章）：
甲方签署日期：
乙方（签字）：
乙方签署日期：
（附件1-7签字页重复上述4类锚点共8处）`,
    anchorMultiplier: 8,
  },
  {
    id: 'sample-invalid-tc01',
    label: '异常样例（TC-01）：含 {{签署日期}} / {% if %} / 未知 {{月新}}',
    fileName: '异常测试-含禁止语法与拼写错误.docx',
    sizeBytes: 61440,
    pageCount: 3,
    hasVba: false,
    textContent: `劳动合同草稿
甲方：{{公司名称}}  乙方：{{员工姓名}}  月薪：{{月新}}
{% if 员工姓名 %}非法控制流测试{% endif %}
落款日期：{{签署日期}}
甲方（公章）：
乙方（签字）：`,
    anchorMultiplier: 1,
  },
  {
    id: 'sample-1page-supplement',
    label: '单页样例（TC-07）：1页简版补充协议（测试单页自动跳过骑缝章）',
    fileName: '薪资与岗位补充协议_单页简版.docx',
    sizeBytes: 42100,
    pageCount: 1,
    hasVba: false,
    textContent: `劳动合同补充协议（单页简版）
甲方：{{公司名称}}（法定代表人：{{法定代表人}}）
乙方：{{员工姓名}}（员工编号：{{员工编号}}，身份证号：{{身份证号}}，手机号：{{手机号}}）
经甲乙双方协商一致，自 {{合同开始日期}} 起至 {{合同结束日期}} 止，乙方担任{{所属部门}}-{{岗位名称}}，调整后转正基本工资为 {{转正基本工资}} 元/月（P={{P基础底薪}}，A={{A能力补贴}}，M={{M管理责任补贴}}）。
甲方（公章）：
甲方签署日期：
乙方（签字）：
乙方签署日期：`,
    anchorMultiplier: 1,
  },
  {
    id: 'sample-macro-docm',
    label: '安全拦截样例：含宏文件 .docm / vbaProject.bin',
    fileName: '带宏危险合同.docm',
    sizeBytes: 98000,
    pageCount: 2,
    hasVba: true,
    textContent: '甲方（公章）： 乙方（签字）：',
    anchorMultiplier: 1,
  },
];

function countOccurrences(haystack, needle) {
  if (!needle) return 0;
  let count = 0;
  let idx = 0;
  while ((idx = haystack.indexOf(needle, idx)) !== -1) {
    count += 1;
    idx += needle.length;
  }
  return count;
}

export function inspectTemplateContent({
  fileName = '',
  sizeBytes = 0,
  uncompressedBytes = 0,
  hasVba = false,
  validZip = true,
  hasDocumentXml = true,
  textContent = '',
  signAnchors = DEFAULT_SIGN_ANCHORS,
  manualVariables = [],
  pageCount = 2,
  anchorMultiplier = 1,
}) {
  const errors = [];
  const warnings = [];
  const steps = [];
  const lower = fileName.toLowerCase();

  // Step 1: File header, macro & ZIP bomb check
  const step1Errors = [];
  if (!lower.endsWith('.docx')) {
    step1Errors.push(`仅允许上传 .docx 格式文件（当前文件：${fileName || '未知'}），已拒绝 .docm 等非标准格式`);
  }
  if (sizeBytes > 10 * 1024 * 1024) {
    step1Errors.push(`文件体积 ${(sizeBytes / 1024 / 1024).toFixed(2)}MB 超过 10MB 上限`);
  }
  if (!validZip || !hasDocumentXml) {
    step1Errors.push('ZIP 文件头或 word/document.xml 缺失，非合法 Word 文档');
  }
  if (hasVba || lower.endsWith('.docm')) {
    step1Errors.push('检测到宏文件（vbaProject.bin / .docm），已安全硬拦截');
  }
  if (uncompressedBytes > 50 * 1024 * 1024) {
    step1Errors.push('解压后大小超过 50MB 限制（防 ZIP Bomb 拦截）');
  }
  if (sizeBytes > 0 && uncompressedBytes > 0 && uncompressedBytes / sizeBytes > 100) {
    step1Errors.push('压缩比超过 100 倍安全上限（防 ZIP Bomb 拦截）');
  }
  steps.push({ key: 'security', title: '1. 文件头、宏与防炸弹校验', passed: step1Errors.length === 0, messages: step1Errors.length ? step1Errors : ['已校验 .docx 结构、无宏且体积合规'] });
  errors.push(...step1Errors);

  // Step 2: SSTI & Placeholder whitelist check
  const step2Errors = [];
  if (/\{%[\s\S]*?%\}/.test(textContent)) {
    step2Errors.push('检测到 Jinja2 控制流标签 {% ... %}（防 SSTI 模板注入硬拦截），仅允许纯变量 {{变量名}}');
  }
  const rawExpressions = [];
  const exprRegex = /\{\{([\s\S]*?)\}\}/g;
  let match;
  while ((match = exprRegex.exec(textContent)) !== null) {
    rawExpressions.push(match[1].trim());
  }
  const declaredVariables = [];
  const unknownVariables = [];
  const manualSet = new Set(manualVariables);

  for (const expr of rawExpressions) {
    if (expr.includes('.') || expr.includes('__') || /[()[\]]/.test(expr)) {
      step2Errors.push(`占位符 {{${expr}}} 包含非法属性访问、双下划线或函数调用（SSTI 硬拦截）`);
      continue;
    }
    if (!/^[\u4e00-\u9fa5A-Za-z0-9_]+$/.test(expr)) {
      step2Errors.push(`占位符 {{${expr}}} 含非法字符，仅允许纯中文/字母变量名`);
      continue;
    }
    if (expr === '签署日期') {
      step2Errors.push('请移除 {{签署日期}}，改为留空的 甲方签署日期： 与 乙方签署日期： 锚点，由法大大自动填充实际签署日期');
      continue;
    }
    if (!declaredVariables.includes(expr)) declaredVariables.push(expr);
    if (!VARIABLE_BY_KEY[expr] && !manualSet.has(expr)) {
      unknownVariables.push(expr);
    }
  }
  if (unknownVariables.length) {
    step2Errors.push(`发现不在白名单中的未知变量：${unknownVariables.map(v => `{{${v}}}`).join('、')}（请修正拼写或在字段映射中显式声明为发前手填项）`);
  }
  steps.push({
    key: 'placeholders',
    title: '2. 占位符白名单与防 SSTI 校验',
    passed: step2Errors.length === 0,
    messages: step2Errors.length ? step2Errors : [`共提取 ${declaredVariables.length} 个合规占位符，0 注入风险`],
  });
  errors.push(...step2Errors);

  // Step 3: Sign & Date Anchor scan
  const step3Errors = [];
  const anchors = { ...DEFAULT_SIGN_ANCHORS, ...(signAnchors || {}) };
  const detectedAnchors = {};
  for (const [k, cfg] of Object.entries(anchors)) {
    const kw = text(cfg?.keyword);
    const hits = countOccurrences(textContent, kw) * (anchorMultiplier || 1);
    detectedAnchors[k] = hits;
    if (hits < 1) {
      step3Errors.push(`缺少必需签章/日期锚点「${kw}」（${cfg?.label || k}，命中 0 次）`);
    }
  }
  steps.push({
    key: 'anchors',
    title: '3. 4 类签章与自动日期锚点扫描',
    passed: step3Errors.length === 0,
    messages: step3Errors.length
      ? step3Errors
      : [`全部 4 类锚点命中正常：公章 ${detectedAnchors.corp_seal} 处、签字 ${detectedAnchors.person_sign} 处、甲方日期 ${detectedAnchors.corp_date} 处、乙方日期 ${detectedAnchors.person_date} 处`],
  });
  errors.push(...step3Errors);

  // Step 4: Mock render & PDF conversion verification
  const mockRenderOk = step1Errors.length === 0 && step2Errors.length === 0 && step3Errors.length === 0;
  const resolvedPageCount = Math.max(1, Number(pageCount) || 1);
  steps.push({
    key: 'mock_render',
    title: '4. 模拟填词与 LibreOffice 转 PDF 试渲染',
    passed: mockRenderOk,
    messages: mockRenderOk
      ? [`全量 mock 数据试渲染通过，输出文字版 PDF 共 ${resolvedPageCount} 页（预览模式模拟）`]
      : ['前置安全/变量/锚点校验未通过，未进入试渲染'],
  });

  if (resolvedPageCount < 2) {
    warnings.push('检测到成品 PDF 为单页（1 页）：即使开启企业骑缝章，法大大发射时也会自动跳过骑缝章以避免接口拒单。');
  }

  const fieldMappings = declaredVariables.map(v => {
    const def = VARIABLE_BY_KEY[v];
    return {
      var: v,
      source: def ? def.source : 'manual',
      resolver_key: def ? v : '',
      required: def ? def.required : true,
      default_value: '',
      empty_display: v === 'A能力补贴' || v === 'M管理责任补贴' || v === 'P基础底薪' ? '0' : '',
      format: def?.format || '文本',
    };
  });

  return {
    passed: errors.length === 0,
    errors,
    warnings,
    steps,
    declaredVariables,
    unknownVariables,
    detectedAnchors,
    fieldMappings,
    pageCount: resolvedPageCount,
    fileSha256: `${simpleHash(fileName + ':' + textContent)}${simpleHash(textContent + ':' + sizeBytes)}`,
  };
}

// Lightweight browser .docx ZIP reader (supports Stored & Deflate entries via DecompressionStream)
export async function parseDocxArrayBuffer(buffer, fileName) {
  const bytes = new Uint8Array(buffer);
  const sizeBytes = bytes.byteLength;
  // ZIP signature PK\x03\x04
  if (bytes.length < 30 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    return { fileName, sizeBytes, validZip: false, hasDocumentXml: false, hasVba: false, textContent: '', pageCount: 1 };
  }
  const view = new DataView(buffer);
  // Locate End of Central Directory (EOCD)
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    return { fileName, sizeBytes, validZip: false, hasDocumentXml: false, hasVba: false, textContent: '', pageCount: 1 };
  }
  const cdCount = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  let ptr = cdOffset;
  let hasDocumentXml = false;
  let hasVba = false;
  let uncompressedBytes = 0;
  let docXmlEntry = null;
  const decoder = new TextDecoder('utf-8');

  for (let i = 0; i < cdCount && ptr + 46 <= bytes.length; i += 1) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;
    const method = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const uncompSize = view.getUint32(ptr + 24, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localOffset = view.getUint32(ptr + 42, true);
    const name = decoder.decode(bytes.slice(ptr + 46, ptr + 46 + nameLen));
    uncompressedBytes += uncompSize;
    if (name === 'word/document.xml') {
      hasDocumentXml = true;
      docXmlEntry = { method, compSize, localOffset };
    }
    if (name.toLowerCase().includes('vbaproject.bin')) hasVba = true;
    ptr += 46 + nameLen + extraLen + commentLen;
  }

  let textContent = '';
  if (docXmlEntry) {
    const lh = docXmlEntry.localOffset;
    const lhNameLen = view.getUint16(lh + 26, true);
    const lhExtraLen = view.getUint16(lh + 28, true);
    const dataStart = lh + 30 + lhNameLen + lhExtraLen;
    const compressed = bytes.slice(dataStart, dataStart + docXmlEntry.compSize);
    let xmlBytes = null;
    if (docXmlEntry.method === 0) {
      xmlBytes = compressed;
    } else if (docXmlEntry.method === 8 && typeof DecompressionStream !== 'undefined') {
      try {
        const ds = new DecompressionStream('deflate-raw');
        const writer = ds.writable.getWriter();
        writer.write(compressed);
        writer.close();
        const outBuf = await new Response(ds.readable).arrayBuffer();
        xmlBytes = new Uint8Array(outBuf);
      } catch {
        xmlBytes = null;
      }
    }
    if (xmlBytes) {
      const xml = decoder.decode(xmlBytes);
      // Merge runs inside paragraphs so Word-split {{变量}} stays intact
      const paragraphs = xml.split(/<\/w:p>/).map(p => p.replace(/<[^>]+>/g, '')).filter(Boolean);
      textContent = paragraphs.join('\n');
    }
  }
  const estimatedPages = Math.max(1, Math.min(20, Math.ceil(Math.max(textContent.length, 400) / 1400)));
  return { fileName, sizeBytes, uncompressedBytes, validZip: true, hasDocumentXml, hasVba, textContent, pageCount: estimatedPages };
}

// ---------------------------------------------------------------------------
// 4. Rule Engine: Fingerprint, Conflict Interception (409), Priority Routing
// ---------------------------------------------------------------------------

export function computeConditionFingerprint(rule) {
  const normalized = {
    company_ids: [...(rule.company_ids || [])].map(String).sort(),
    employment_types: [...(rule.employment_types || [])].map(String).sort(),
    department_ids: [...(rule.department_ids || [])].map(String).sort(),
    position_ids: [...(rule.position_ids || [])].map(String).sort(),
    position_keywords: [...(rule.position_keywords || [])].map(s => text(s).toLowerCase()).filter(Boolean).sort(),
    pay_unit: text(rule.pay_unit),
    salary_min: rule.salary_min === null || rule.salary_min === undefined || rule.salary_min === '' ? null : Number(rule.salary_min),
    salary_max: rule.salary_max === null || rule.salary_max === undefined || rule.salary_max === '' ? null : Number(rule.salary_max),
  };
  return simpleHash(JSON.stringify(normalized));
}

export function getAncestorDepartmentIds(departments, departmentId) {
  const ids = new Set();
  let cur = departmentId;
  let guard = 0;
  while (cur && guard < 20) {
    ids.add(cur);
    const found = (departments || []).find(d => d.id === cur);
    cur = found?.parentId || '';
    guard += 1;
  }
  return ids;
}

export function evaluateDispatchRule(rule, ctx, departments = []) {
  const checks = [];
  let matched = true;

  if (rule.company_ids?.length) {
    const ok = !!ctx.company_id && rule.company_ids.includes(ctx.company_id);
    checks.push({ dim: '签约公司', ok, detail: ok ? `命中 ${ctx.company_name || ctx.company_id}` : `员工签约公司(${ctx.company_name || '空'})不在规则范围` });
    if (!ok) matched = false;
  }
  if (rule.employment_types?.length) {
    const ok = !!ctx.employment_type && rule.employment_types.includes(ctx.employment_type);
    checks.push({ dim: '用工类型', ok, detail: ok ? `命中 ${ctx.employment_type}` : `用工类型(${ctx.employment_type || '空'})不匹配` });
    if (!ok) matched = false;
  }
  if (rule.department_ids?.length) {
    const ancestors = getAncestorDepartmentIds(departments, ctx.department_id);
    const ok = rule.department_ids.some(id => ancestors.has(id));
    checks.push({ dim: '所属部门', ok, detail: ok ? `命中部门树(${ctx.department_name || ctx.department_id})` : `部门(${ctx.department_name || '空'})不在规则部门及子部门下` });
    if (!ok) matched = false;
  }
  if (rule.position_ids?.length || rule.position_keywords?.length) {
    const posIdOk = rule.position_ids?.length ? rule.position_ids.includes(ctx.position_id) : false;
    const posText = `${ctx.position_name || ''} ${ctx.offer_position_info || ''}`.toLowerCase();
    const kwOk = rule.position_keywords?.length ? rule.position_keywords.some(kw => posText.includes(text(kw).toLowerCase())) : false;
    const ok = posIdOk || kwOk;
    checks.push({ dim: '岗位/关键字', ok, detail: ok ? `命中岗位(${ctx.position_name || ctx.offer_position_info})` : `岗位(${ctx.position_name || '空'})未命中指定岗位或关键字` });
    if (!ok) matched = false;
  }
  if (rule.pay_unit) {
    const ok = ctx.pay_unit === rule.pay_unit;
    checks.push({ dim: '计薪方式', ok, detail: ok ? `命中 ${PAY_UNIT_LABELS[ctx.pay_unit] || ctx.pay_unit}` : `计薪方式(${PAY_UNIT_LABELS[ctx.pay_unit] || '未知'})与规则(${PAY_UNIT_LABELS[rule.pay_unit]})不符` });
    if (!ok) matched = false;
  }
  const hasMin = rule.salary_min !== null && rule.salary_min !== undefined && rule.salary_min !== '';
  const hasMax = rule.salary_max !== null && rule.salary_max !== undefined && rule.salary_max !== '';
  if (hasMin || hasMax) {
    if (ctx.base_salary === null || ctx.base_salary === undefined || !Number.isFinite(Number(ctx.base_salary))) {
      checks.push({ dim: '薪资区间', ok: false, detail: '员工基数薪资未知，按规则判定为不命中' });
      matched = false;
    } else {
      const sal = Number(ctx.base_salary);
      const minOk = !hasMin || sal >= Number(rule.salary_min);
      const maxOk = !hasMax || sal <= Number(rule.salary_max);
      const ok = minOk && maxOk;
      checks.push({ dim: '薪资区间', ok, detail: ok ? `薪资 ${sal} 落在 [${hasMin ? rule.salary_min : '0'}, ${hasMax ? rule.salary_max : '∞'}]` : `薪资 ${sal} 超出区间 [${hasMin ? rule.salary_min : '0'}, ${hasMax ? rule.salary_max : '∞'}]` });
      if (!ok) matched = false;
    }
  }
  if (!checks.length) {
    checks.push({ dim: '兜底条件', ok: true, detail: '该场景无附加限制条件（全量命中）' });
  }
  return { matched, checks };
}

export function matchDispatchRule(state, scene, ctx, departments = []) {
  const candidates = (state.rules || [])
    .filter(r => r.scene === scene && r.is_enabled)
    .map(r => {
      const tpl = (state.templates || []).find(t => t.id === r.template_id);
      return { rule: r, template: tpl };
    })
    .filter(item => item.template && item.template.status === 'PUBLISHED' && item.template.current_version_id)
    .sort((a, b) => (a.rule.priority - b.rule.priority) || String(a.rule.id).localeCompare(String(b.rule.id)));

  const trace = [];
  let winner = null;
  for (const { rule, template } of candidates) {
    const evalRes = evaluateDispatchRule(rule, ctx, departments);
    const version = (template.versions || []).find(v => v.id === template.current_version_id) || template.versions?.at(-1);
    const entry = {
      ruleId: rule.id,
      ruleName: rule.name,
      priority: rule.priority,
      trigger_mode: rule.trigger_mode,
      templateId: template.id,
      templateName: template.name,
      versionId: version?.id,
      versionNo: version?.version_no,
      matched: evalRes.matched,
      selected: false,
      checks: evalRes.checks,
    };
    if (evalRes.matched && !winner) {
      entry.selected = true;
      winner = { rule, template, version };
    }
    trace.push(entry);
  }
  if (!winner) {
    return { status: 'UNMATCHED', matched: false, rule: null, template: null, version: null, trace };
  }
  return { status: 'MATCHED', matched: true, ...winner, trace };
}

// ---------------------------------------------------------------------------
// 5. Seed Data (Realistic Companies, Templates, Rules, Offer Approvals, Batches)
// ---------------------------------------------------------------------------

export function createContractCenterSeed(day = beijingToday()) {
  const entities = [
    {
      id: 'entity-cq',
      company_id: 'comp-cq-muchen',
      company_name: '重庆沐晨人工智能科技有限公司',
      fadada_corp_open_id: 'FDD_CORP_CQ_MUCHEN_001',
      default_seal_id: 'SEAL_CQ_CORP_202601',
      cross_page_seal_id: 'SEAL_CQ_CROSS_202601',
      silent_sign_enabled: true,
      legal_representative: '陆宇浩',
      registered_address: '重庆市渝中区新华路388号汉国中心A座18层',
      contact_phone: '023-63881001',
      is_enabled: true,
      last_verified_at: `${day}T09:15:00+08:00`,
      last_verify_result: { ok: true, message: 'corpOpenId、公章及静默签授权核验通过' },
      updated_at: `${day}T09:15:00+08:00`,
    },
    {
      id: 'entity-cd',
      company_id: 'comp-cd-muchen',
      company_name: '成都沐晨数据科技有限公司',
      fadada_corp_open_id: 'FDD_CORP_CD_MUCHEN_002',
      default_seal_id: 'SEAL_CD_CORP_202602',
      cross_page_seal_id: '',
      silent_sign_enabled: true,
      legal_representative: '陆宇浩',
      registered_address: '成都市高新区天府大道北段太平洋保险金融大厦12层',
      contact_phone: '028-85129002',
      is_enabled: true,
      last_verified_at: `${day}T09:18:00+08:00`,
      last_verify_result: { ok: true, message: 'corpOpenId 与默认公章核验通过（骑缝章复用默认公章）' },
      updated_at: `${day}T09:18:00+08:00`,
    },
    {
      id: 'entity-sh',
      company_id: 'comp-sh-muchen',
      company_name: '上海沐晨科技分公司',
      fadada_corp_open_id: 'FDD_CORP_SH_PENDING',
      default_seal_id: 'SEAL_SH_CORP_PENDING',
      cross_page_seal_id: '',
      silent_sign_enabled: false,
      legal_representative: '陆宇浩',
      registered_address: '上海市浦东新区张江高科技园区科苑路88号',
      contact_phone: '021-50809003',
      is_enabled: false,
      last_verified_at: null,
      last_verify_result: null,
      updated_at: `${day}T09:20:00+08:00`,
    },
  ];

  const ftInspection = inspectTemplateContent(SAMPLE_DOCX_PRESETS[0]);
  const internText = `在校实习生实习协议（标准版）
甲方：{{公司名称}}    法定代表人：{{法定代表人}}    注册地址：{{公司注册地址}}
乙方：{{员工姓名}}    员工编号：{{员工编号}}    身份证号：{{身份证号}}    手机号：{{手机号}}
通讯地址：{{通讯地址}}
用工类型：{{全职勾选}}全职  {{实习勾选}}实习  {{兼职勾选}}兼职  {{劳务勾选}}劳务
一、实习岗位：{{所属部门}} - {{岗位名称}}，工作地点 {{工作地点}}，报到日期 {{入职日期}}。
二、实习期限：自 {{合同开始日期}} 起至 {{合同结束日期}} 止（期限 {{合同年限}} 年）。
三、实习补贴：按实际出勤计发，标准为 {{日薪}} 元/天。
甲方（公章）：
甲方签署日期：
乙方（签字）：
乙方签署日期：`;
  const internInspection = inspectTemplateContent({
    fileName: '重庆沐晨-在校实习生协议_v2026.docx',
    sizeBytes: 96400,
    pageCount: 3,
    textContent: internText,
    anchorMultiplier: 2,
  });
  const suppInspection = inspectTemplateContent(SAMPLE_DOCX_PRESETS[2]);
  const draftText = `兼职劳务合作协议（草稿）
甲方：{{公司名称}}    乙方：{{员工姓名}}（{{手机号}}，{{身份证号}}）
岗位：{{岗位名称}}    时薪：{{时薪}} 元/小时    期限：{{合同开始日期}} 至 {{合同结束日期}}
甲方（公章）：
甲方签署日期：
乙方（签字）：
乙方签署日期：`;
  const draftInspection = inspectTemplateContent({
    fileName: '兼职劳务协议_草稿.docx',
    sizeBytes: 51200,
    pageCount: 2,
    textContent: draftText,
  });

  const templates = [
    {
      id: 'tpl-ft-labor',
      code: 'labor_ft_2026',
      name: '重庆沐晨-全职劳动合同（含8附件）',
      contract_type: '劳动合同',
      status: 'PUBLISHED',
      current_version_id: 'tplv-ft-labor-1',
      signing_order: 'EMPLOYEE_FIRST',
      enable_cross_page_seal: true,
      cross_page_seal_config: clone(DEFAULT_CROSS_PAGE_CONFIG),
      sign_anchors: clone(DEFAULT_SIGN_ANCHORS),
      default_term_config: { contract_years: 3, probation_months: 3, start_date_source: 'hire_date' },
      allow_manual_select: true,
      updated_at: `${day}T09:30:00+08:00`,
      updated_by: '人事 · 周宁',
      versions: [
        {
          id: 'tplv-ft-labor-1',
          version_no: 1,
          source_file_path: 'hr/contract-templates/tpl-ft-labor/v1/ft_labor_v1.docx',
          file_name: SAMPLE_DOCX_PRESETS[0].fileName,
          file_sha256: ftInspection.fileSha256,
          text_content: SAMPLE_DOCX_PRESETS[0].textContent,
          page_count: 8,
          declared_variables: ftInspection.declaredVariables,
          field_mappings: ftInspection.fieldMappings,
          detected_anchors: ftInspection.detectedAnchors,
          sign_anchors_snapshot: clone(DEFAULT_SIGN_ANCHORS),
          enable_cross_page_seal_snapshot: true,
          cross_page_seal_config_snapshot: clone(DEFAULT_CROSS_PAGE_CONFIG),
          default_term_config_snapshot: { contract_years: 3, probation_months: 3, start_date_source: 'hire_date' },
          change_note: '2026 标准版，主合同+8份附件合并为单份 Word，启用企业骑缝章',
          created_by: '人事 · 周宁',
          created_at: `${day}T09:30:00+08:00`,
        },
      ],
    },
    {
      id: 'tpl-intern-std',
      code: 'intern_std_2026',
      name: '在校实习生协议（日薪标准版）',
      contract_type: '实习生协议',
      status: 'PUBLISHED',
      current_version_id: 'tplv-intern-1',
      signing_order: 'EMPLOYEE_FIRST',
      enable_cross_page_seal: true,
      cross_page_seal_config: clone(DEFAULT_CROSS_PAGE_CONFIG),
      sign_anchors: clone(DEFAULT_SIGN_ANCHORS),
      default_term_config: { contract_years: 0.5, probation_months: 0, start_date_source: 'hire_date' },
      allow_manual_select: true,
      updated_at: `${day}T09:35:00+08:00`,
      updated_by: '人事 · 周宁',
      versions: [
        {
          id: 'tplv-intern-1',
          version_no: 1,
          source_file_path: 'hr/contract-templates/tpl-intern-std/v1/intern_v1.docx',
          file_name: '重庆沐晨-在校实习生协议_v2026.docx',
          file_sha256: internInspection.fileSha256,
          text_content: internText,
          page_count: 3,
          declared_variables: internInspection.declaredVariables,
          field_mappings: internInspection.fieldMappings,
          detected_anchors: internInspection.detectedAnchors,
          sign_anchors_snapshot: clone(DEFAULT_SIGN_ANCHORS),
          enable_cross_page_seal_snapshot: true,
          cross_page_seal_config_snapshot: clone(DEFAULT_CROSS_PAGE_CONFIG),
          default_term_config_snapshot: { contract_years: 0.5, probation_months: 0, start_date_source: 'hire_date' },
          change_note: '2026 实习生日薪协议，默认6个月、无试用期',
          created_by: '人事 · 周宁',
          created_at: `${day}T09:35:00+08:00`,
        },
      ],
    },
    {
      id: 'tpl-supp-1p',
      code: 'supplement_1p_2026',
      name: '薪资与岗位补充协议（单页简版）',
      contract_type: '补充协议',
      status: 'PUBLISHED',
      current_version_id: 'tplv-supp-1',
      signing_order: 'EMPLOYEE_FIRST',
      enable_cross_page_seal: true,
      cross_page_seal_config: clone(DEFAULT_CROSS_PAGE_CONFIG),
      sign_anchors: clone(DEFAULT_SIGN_ANCHORS),
      default_term_config: { contract_years: 1, probation_months: 0, start_date_source: 'hire_date' },
      allow_manual_select: true,
      updated_at: `${day}T09:40:00+08:00`,
      updated_by: '人事 · 周宁',
      versions: [
        {
          id: 'tplv-supp-1',
          version_no: 1,
          source_file_path: 'hr/contract-templates/tpl-supp-1p/v1/supp_1p_v1.docx',
          file_name: SAMPLE_DOCX_PRESETS[2].fileName,
          file_sha256: suppInspection.fileSha256,
          text_content: SAMPLE_DOCX_PRESETS[2].textContent,
          page_count: 1,
          declared_variables: suppInspection.declaredVariables,
          field_mappings: suppInspection.fieldMappings,
          detected_anchors: suppInspection.detectedAnchors,
          sign_anchors_snapshot: clone(DEFAULT_SIGN_ANCHORS),
          enable_cross_page_seal_snapshot: true,
          cross_page_seal_config_snapshot: clone(DEFAULT_CROSS_PAGE_CONFIG),
          default_term_config_snapshot: { contract_years: 1, probation_months: 0, start_date_source: 'hire_date' },
          change_note: '单页简版补充协议（测试开启骑缝章但单页 PDF 自动跳过）',
          created_by: '人事 · 周宁',
          created_at: `${day}T09:40:00+08:00`,
        },
      ],
    },
    {
      id: 'tpl-parttime-draft',
      code: 'parttime_hourly_draft',
      name: '兼职劳务协议（时薪草稿）',
      contract_type: '兼职劳务合同',
      status: 'DRAFT',
      current_version_id: 'tplv-pt-1',
      signing_order: 'EMPLOYEE_FIRST',
      enable_cross_page_seal: false,
      cross_page_seal_config: clone(DEFAULT_CROSS_PAGE_CONFIG),
      sign_anchors: clone(DEFAULT_SIGN_ANCHORS),
      default_term_config: { contract_years: 1, probation_months: 0, start_date_source: 'hire_date' },
      allow_manual_select: false,
      updated_at: `${day}T09:45:00+08:00`,
      updated_by: '人事 · 周宁',
      versions: [
        {
          id: 'tplv-pt-1',
          version_no: 1,
          source_file_path: 'hr/contract-templates/tpl-parttime-draft/v1/pt_v1.docx',
          file_name: '兼职劳务协议_草稿.docx',
          file_sha256: draftInspection.fileSha256,
          text_content: draftText,
          page_count: 2,
          declared_variables: draftInspection.declaredVariables,
          field_mappings: draftInspection.fieldMappings,
          detected_anchors: draftInspection.detectedAnchors,
          sign_anchors_snapshot: clone(DEFAULT_SIGN_ANCHORS),
          enable_cross_page_seal_snapshot: false,
          cross_page_seal_config_snapshot: clone(DEFAULT_CROSS_PAGE_CONFIG),
          default_term_config_snapshot: { contract_years: 1, probation_months: 0, start_date_source: 'hire_date' },
          change_note: '法务审核中草稿',
          created_by: '人事 · 周宁',
          created_at: `${day}T09:45:00+08:00`,
        },
      ],
    },
  ];

  const baseRules = [
    {
      id: 'rule-ob-ft-cq',
      name: '重庆沐晨-全职入职-月薪劳动合同',
      scene: 'ONBOARDING',
      trigger_mode: 'MANUAL_CONFIRM',
      priority: 10,
      is_enabled: true,
      template_id: 'tpl-ft-labor',
      template_ids_reserved: [],
      company_ids: ['comp-cq-muchen'],
      employment_types: ['全职'],
      department_ids: ['dept-9'],
      position_ids: [],
      position_keywords: ['标注', '评测', '研发'],
      pay_unit: 'MONTHLY',
      salary_min: 4000,
      salary_max: 30000,
      updated_at: `${day}T09:50:00+08:00`,
    },
    {
      id: 'rule-ob-intern-auto',
      name: '在校实习生入职-日薪协议（自动发）',
      scene: 'ONBOARDING',
      trigger_mode: 'AUTO_DISPATCH',
      priority: 20,
      is_enabled: true,
      template_id: 'tpl-intern-std',
      template_ids_reserved: [],
      company_ids: ['comp-cq-muchen', 'comp-cd-muchen'],
      employment_types: ['在校实习生'],
      department_ids: [],
      position_ids: [],
      position_keywords: [],
      pay_unit: 'DAILY',
      salary_min: null,
      salary_max: null,
      updated_at: `${day}T09:52:00+08:00`,
    },
    {
      id: 'rule-rn-ft',
      name: '全职续签-劳动合同（待HR确认）',
      scene: 'RENEWAL',
      trigger_mode: 'MANUAL_CONFIRM',
      priority: 10,
      is_enabled: true,
      template_id: 'tpl-ft-labor',
      template_ids_reserved: [],
      company_ids: [],
      employment_types: ['全职'],
      department_ids: [],
      position_ids: [],
      position_keywords: [],
      pay_unit: 'MONTHLY',
      salary_min: null,
      salary_max: null,
      updated_at: `${day}T09:55:00+08:00`,
    },
    {
      id: 'rule-rn-intern',
      name: '实习生续签-日薪实习协议',
      scene: 'RENEWAL',
      trigger_mode: 'AUTO_DISPATCH',
      priority: 20,
      is_enabled: true,
      template_id: 'tpl-intern-std',
      template_ids_reserved: [],
      company_ids: [],
      employment_types: ['在校实习生'],
      department_ids: [],
      position_ids: [],
      position_keywords: [],
      pay_unit: 'DAILY',
      salary_min: null,
      salary_max: null,
      updated_at: `${day}T09:56:00+08:00`,
    },
  ].map(r => ({ ...r, condition_fingerprint: computeConditionFingerprint(r) }));

  // Feishu Offer Approval Table (tblY0I2ZMgD6XbQ8) fixtures aligned with hrWorkspace people + TC-04
  const offerSnapshots = [
    {
      id: 'offer-hr-1',
      recruitmentNo: '招聘-模拟-1831',
      candidateName: '林悦',
      approvalStatus: '通过',
      department: '通用评测交付线',
      jobNature: '全职',
      positionInfo: '数据标注员',
      jobTitle: '数据标注员',
      grade: 'P3',
      regularP: '7000',
      regularA: '/',
      regularM: '1500',
      bonusV: '按项目KPI核发',
      probationP: '5600',
      probationA: '/',
      probationM: '1200',
      probationSalaryText: '6800元/月',
      regularSalaryText: '8500元/月',
      payUnit: 'MONTHLY',
      createdAt: `${day}T08:00:00+08:00`,
    },
    {
      id: 'offer-hr-2',
      recruitmentNo: '招聘-模拟-1832',
      candidateName: '陈可',
      approvalStatus: '通过',
      department: '多语种交付线',
      jobNature: '实习',
      positionInfo: '多语种评测员',
      jobTitle: '多语种评测实习生',
      grade: 'P1',
      regularP: '180',
      regularA: '/',
      regularM: '/',
      bonusV: '/',
      probationP: '180',
      probationA: '/',
      probationM: '/',
      probationSalaryText: '180元/天',
      regularSalaryText: '180元/天',
      payUnit: 'DAILY',
      dailyPay: '180',
      createdAt: `${day}T08:05:00+08:00`,
    },
    {
      id: 'offer-hr-3',
      recruitmentNo: '招聘-模拟-1833',
      candidateName: '许宁',
      approvalStatus: '通过',
      department: '通用评测交付线',
      jobNature: '全职',
      positionInfo: '数据标注员',
      jobTitle: '高级数据标注员',
      grade: 'P4',
      regularP: '7000',
      regularA: '/',
      regularM: '1500',
      bonusV: '季度绩效',
      probationP: '5600',
      probationA: '/',
      probationM: '1200',
      probationSalaryText: '6800元/月',
      regularSalaryText: '8500元/月',
      payUnit: 'MONTHLY',
      createdAt: `${day}T08:10:00+08:00`,
    },
    {
      id: 'offer-hr-8',
      recruitmentNo: '招聘-模拟-1838',
      candidateName: '温予宁',
      approvalStatus: '通过',
      department: '通用评测交付线',
      jobNature: '全职',
      positionInfo: '数据标注员',
      jobTitle: '数据标注员',
      grade: 'P2',
      regularP: '6200',
      regularA: '800',
      regularM: '/',
      bonusV: '无',
      probationP: '5000',
      probationA: '600',
      probationM: '/',
      probationSalaryText: '5600元/月',
      regularSalaryText: '7000元/月',
      payUnit: 'MONTHLY',
      createdAt: `${day}T08:20:00+08:00`,
    },
    {
      id: 'offer-hr-9',
      recruitmentNo: '招聘-模拟-1839',
      candidateName: '邓思妍',
      approvalStatus: '通过',
      department: '通用评测交付线',
      jobNature: '全职',
      positionInfo: '数据标注员',
      jobTitle: '数据标注员',
      grade: '特殊定薪',
      regularP: '6500',
      regularA: '待定',
      regularM: '500',
      bonusV: '/',
      probationP: '5200',
      probationA: '待定',
      probationM: '400',
      probationSalaryText: '待定',
      regularSalaryText: '待定',
      payUnit: 'MONTHLY',
      createdAt: `${day}T08:25:00+08:00`,
    },
    {
      id: 'offer-hr-10',
      recruitmentNo: '招聘-模拟-1840',
      candidateName: '周以晴',
      approvalStatus: '审批中',
      department: '通用评测交付线',
      jobNature: '全职',
      positionInfo: '数据标注员',
      jobTitle: '数据标注员',
      grade: 'P3',
      regularP: '6000',
      regularA: '1000',
      regularM: '/',
      bonusV: '/',
      probationP: '4800',
      probationA: '800',
      probationM: '/',
      probationSalaryText: '5600元/月',
      regularSalaryText: '7000元/月',
      payUnit: 'MONTHLY',
      createdAt: `${day}T08:30:00+08:00`,
    },
  ];

  // Map personId -> extra preview profile (company_id, real phone/idNumber/address when missing in hrWorkspace demo seed)
  const personExtras = {
    'hr-1': { company_id: 'comp-cq-muchen', phone: '13800138831', idNumber: '500103199906154321', address: '重庆市南岸区学府大道66号' },
    'hr-2': { company_id: 'comp-cd-muchen', phone: '13800138832', idNumber: '510104200308201234', address: '成都市武侯区望江路29号' },
    'hr-3': { company_id: 'comp-cq-muchen', phone: '13800138833', idNumber: '500105199811083210', address: '重庆市江北区观音桥步行街18号' },
    'hr-4': { company_id: 'comp-sh-muchen', phone: '13800138834', idNumber: '310115197504129876', address: '上海市浦东新区张江路100号' },
    'hr-5': { company_id: 'comp-cq-muchen', phone: '13800138835', idNumber: '500106199703034567', address: '重庆市沙坪坝区三峡广场12号' },
    'hr-8': { company_id: 'comp-cq-muchen', phone: '13800138838', idNumber: '', address: '' },
    'hr-9': { company_id: 'comp-cq-muchen', phone: '13800138839', idNumber: '500108200001015678', address: '重庆市渝北区龙湖时代天街5栋' },
    'hr-10': { company_id: 'comp-cq-muchen', phone: '13800138840', idNumber: '500103200105192468', address: '重庆市渝中区解放碑88号' },
  };

  // Sample external Fadada tasks available to claim (TC-08)
  const externalFadadaPool = [
    {
      sign_task_id: 'FDD-EXT-20261214-01',
      company_id: 'comp-cq-muchen',
      company_name: '重庆沐晨人工智能科技有限公司',
      signer_name: '许宁',
      signer_phone: '13800138833',
      contract_type: '劳动合同',
      status: 'signed',
      signed_at: `${day}T10:30:00+08:00`,
      start_date: day,
      end_date: nextDay(addYearsIso(day, 3), -1),
      subject: '法大大直签-许宁-劳动合同',
    },
    {
      sign_task_id: 'FDD-EXT-20261214-02',
      company_id: 'comp-cd-muchen',
      company_name: '成都沐晨数据科技有限公司',
      signer_name: '林悦',
      signer_phone: '13800138831',
      contract_type: '保密协议',
      status: 'signing',
      signed_at: '',
      start_date: day,
      end_date: nextDay(addYearsIso(day, 2), -1),
      subject: '法大大直签-林悦-专项保密协议（用于演示企业主体不一致拦截）',
    },
  ];

  const batches = [
    {
      id: 'batch-demo-001',
      idempotency_key: 'idem-demo-001',
      entry_source: 'ONBOARDING_LIST',
      selection_mode: 'RULE_MATCHED',
      default_template_id: null,
      created_by: '人事 · 周宁',
      created_at: `${day}T10:05:00+08:00`,
      signing_mode: 'hybrid',
      items: [
        {
          id: 'bitem-demo-1',
          person_id: 'hr-1',
          person_name: '林悦',
          employee_no: 'MCE00001831',
          onboarding_id: 'onboarding-hr-1',
          renewal_id: null,
          template_id: 'tpl-ft-labor',
          template_name: '重庆沐晨-全职劳动合同（含8附件）',
          template_version_id: 'tplv-ft-labor-1',
          template_version_no: 1,
          matched_rule_id: 'rule-ob-ft-cq',
          matched_rule_name: '重庆沐晨-全职入职-月薪劳动合同',
          contract_id: 'personnel-contract-active',
          sign_task_id: 'SIGN-2026-001',
          launch_reference: 'LREF-DEMO-001',
          item_status: 'SIGNED',
          cross_page_seal_applied: true,
          error_code: '',
          error_message: '',
          field_overrides: {},
          rendered_fields: { 员工姓名: '林悦', 转正基本工资: '8500', 试用期基本工资: '6800', 试用期基本工资大写: '陆仟捌佰元整' },
          updated_at: `${day}T10:12:00+08:00`,
        },
      ],
    },
  ];

  return {
    schema: 1,
    signing_mode: 'hybrid',
    entities,
    templates,
    rules: baseRules,
    offerSnapshots,
    personExtras,
    externalFadadaPool,
    batches,
    audit: [
      { id: 'cc-aud-1', at: `${day}T09:30:00+08:00`, actor: '人事 · 周宁', action: 'template.publish', target: 'labor_ft_2026 (v1)', detail: '发布全职劳动合同模板 v1（启用骑缝章）' },
      { id: 'cc-aud-2', at: `${day}T09:50:00+08:00`, actor: '人事 · 周宁', action: 'rule.enable', target: '重庆沐晨-全职入职-月薪劳动合同', detail: '启用入职规则（优先级 10，模式：待HR确认发）' },
    ],
  };
}

let memoryCenter = null;
const centerListeners = new Set();

export function subscribeContractCenter(fn) {
  centerListeners.add(fn);
  const onStorage = e => { if (e.key === CONTRACT_CENTER_KEY) fn(); };
  globalThis.addEventListener?.('storage', onStorage);
  return () => {
    centerListeners.delete(fn);
    globalThis.removeEventListener?.('storage', onStorage);
  };
}

function notifyCenter() {
  centerListeners.forEach(fn => { try { fn(); } catch { /* ignore */ } });
}

export function loadContractCenter() {
  if (typeof localStorage === 'undefined') {
    if (!memoryCenter) memoryCenter = createContractCenterSeed();
    return clone(memoryCenter);
  }
  const raw = localStorage.getItem(CONTRACT_CENTER_KEY);
  if (!raw) {
    const seed = createContractCenterSeed();
    localStorage.setItem(CONTRACT_CENTER_KEY, JSON.stringify(seed));
    return seed;
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.schema === 1 && Array.isArray(parsed.templates)) return parsed;
  } catch { /* fall through */ }
  const seed = createContractCenterSeed();
  localStorage.setItem(CONTRACT_CENTER_KEY, JSON.stringify(seed));
  return seed;
}

export function saveContractCenter(next) {
  const snapshot = clone(next);
  if (typeof localStorage === 'undefined') {
    memoryCenter = snapshot;
  } else {
    localStorage.setItem(CONTRACT_CENTER_KEY, JSON.stringify(snapshot));
  }
  notifyCenter();
  return snapshot;
}

export function resetContractCenter(day = beijingToday()) {
  return saveContractCenter(createContractCenterSeed(day));
}

function appendAudit(state, actor, action, target, detail) {
  state.audit ||= [];
  state.audit.unshift({
    id: makeId('cc-aud'),
    at: new Date().toISOString(),
    actor: actor || '人事 · 周宁',
    action,
    target,
    detail,
  });
}

// ---------------------------------------------------------------------------
// 6. Mutations: Signing Entities, Templates & Immutable Versions, Rules
// ---------------------------------------------------------------------------

export function setSigningMode(mode, actor = '人事 · 周宁') {
  if (!['hybrid', 'legacy_template', 'word_pdf'].includes(mode)) throw new Error('不支持的灰度模式');
  const state = loadContractCenter();
  state.signing_mode = mode;
  appendAudit(state, actor, 'config.signing_mode', 'CONTRACT_SIGNING_MODE', `灰度开关切换为 ${mode}`);
  return saveContractCenter(state);
}

export function upsertSigningEntity(payload, actor = '人事 · 周宁') {
  const state = loadContractCenter();
  const companyName = text(payload.company_name);
  const companyId = text(payload.company_id) || `comp-${simpleHash(companyName).slice(0, 6)}`;
  if (!companyName) throw new Error('请填写签约主体公司名称');
  if (!text(payload.fadada_corp_open_id)) throw new Error('请填写法大大 corpOpenId');
  if (!text(payload.default_seal_id)) throw new Error('请填写企业公章 sealId');

  const existing = payload.id
    ? state.entities.find(e => e.id === payload.id)
    : state.entities.find(e => e.company_id === companyId);

  if (!payload.id && existing) throw new Error('该签约主体公司已存在电子签配置');

  const record = {
    id: existing?.id || makeId('entity'),
    company_id: existing?.company_id || companyId,
    company_name: companyName,
    fadada_corp_open_id: text(payload.fadada_corp_open_id),
    default_seal_id: text(payload.default_seal_id),
    cross_page_seal_id: text(payload.cross_page_seal_id),
    silent_sign_enabled: Boolean(payload.silent_sign_enabled),
    legal_representative: text(payload.legal_representative),
    registered_address: text(payload.registered_address),
    contact_phone: text(payload.contact_phone),
    is_enabled: Boolean(payload.is_enabled),
    last_verified_at: existing?.last_verified_at || null,
    last_verify_result: existing?.last_verify_result || null,
    updated_at: new Date().toISOString(),
  };

  if (existing) {
    Object.assign(existing, record);
    appendAudit(state, actor, 'entity.update', companyName, `更新电子签配置（静默签：${record.silent_sign_enabled ? '已开通' : '未开通'}，状态：${record.is_enabled ? '启用' : '停用'}）`);
  } else {
    state.entities.push(record);
    appendAudit(state, actor, 'entity.create', companyName, '新增签约主体电子签配置');
  }
  return saveContractCenter(state);
}

export function verifySigningEntity(entityId, actor = '人事 · 周宁') {
  const state = loadContractCenter();
  const entity = state.entities.find(e => e.id === entityId);
  if (!entity) throw new Error('签约主体配置不存在');
  const now = new Date().toISOString();
  const pendingLike = /pending/i.test(entity.fadada_corp_open_id) || /pending/i.test(entity.default_seal_id);
  const ok = !pendingLike && !!entity.fadada_corp_open_id && !!entity.default_seal_id && entity.silent_sign_enabled;
  entity.last_verified_at = now;
  entity.last_verify_result = ok
    ? { ok: true, message: `连通性校验通过：corpOpenId(${entity.fadada_corp_open_id})、公章(${entity.default_seal_id})${entity.cross_page_seal_id ? `、骑缝章(${entity.cross_page_seal_id})` : '（骑缝章复用默认公章）'}及企业静默签授权有效` }
    : {
        ok: false,
        message: !entity.silent_sign_enabled
          ? '连通性核验未通过：该主体尚未在法大大开通企业静默签授权，禁止发起电子签'
          : '连通性核验未通过：corpOpenId 或 sealId 为待配置占位值，请在法大大后台核实真实编号',
      };
  entity.updated_at = now;
  appendAudit(state, actor, 'entity.verify', entity.company_name, entity.last_verify_result.message);
  return { state: saveContractCenter(state), result: entity.last_verify_result };
}

export function createContractTemplate(payload, actor = '人事 · 周宁') {
  const state = loadContractCenter();
  const code = text(payload.code);
  const name = text(payload.name);
  const contractType = text(payload.contract_type);
  if (!/^[a-zA-Z0-9_-]{2,64}$/.test(code)) throw new Error('模板编码须为 2-64 位字母、数字、下划线或短横线');
  if (state.templates.some(t => t.code.toLowerCase() === code.toLowerCase())) throw new Error(`模板编码「${code}」已存在`);
  if (!name) throw new Error('请填写模板展示名');
  if (!contractType) throw new Error('请选择归档合同类型');

  const inspection = payload.inspection || inspectTemplateContent({
    fileName: payload.file_name,
    sizeBytes: payload.size_bytes,
    uncompressedBytes: payload.uncompressed_bytes,
    hasVba: payload.has_vba,
    textContent: payload.text_content,
    signAnchors: payload.sign_anchors,
    manualVariables: (payload.field_mappings || []).filter(m => m.source === 'manual').map(m => m.var),
    pageCount: payload.page_count,
    anchorMultiplier: payload.anchor_multiplier || 1,
  });

  const targetStatus = payload.publish ? 'PUBLISHED' : 'DRAFT';
  if (targetStatus === 'PUBLISHED' && !inspection.passed) {
    throw new Error(`上传体检未通过，禁止发布为 PUBLISHED：${inspection.errors.join('；')}`);
  }

  const now = new Date().toISOString();
  const templateId = makeId('tpl');
  const versionId = `${templateId}-v1`;
  const signAnchors = clone(payload.sign_anchors || DEFAULT_SIGN_ANCHORS);
  const defaultTerm = clone(payload.default_term_config || { contract_years: 3, probation_months: 3, start_date_source: 'hire_date' });
  const crossCfg = clone(payload.cross_page_seal_config || DEFAULT_CROSS_PAGE_CONFIG);
  const enableCross = Boolean(payload.enable_cross_page_seal);

  const version = {
    id: versionId,
    version_no: 1,
    source_file_path: `hr/contract-templates/${templateId}/v1/${inspection.fileSha256.slice(0, 16)}.docx`,
    file_name: payload.file_name || `${code}.docx`,
    file_sha256: inspection.fileSha256,
    text_content: payload.text_content || '',
    page_count: inspection.pageCount,
    declared_variables: inspection.declaredVariables,
    field_mappings: clone(payload.field_mappings?.length ? payload.field_mappings : inspection.fieldMappings),
    detected_anchors: inspection.detectedAnchors,
    sign_anchors_snapshot: signAnchors,
    enable_cross_page_seal_snapshot: enableCross,
    cross_page_seal_config_snapshot: crossCfg,
    default_term_config_snapshot: defaultTerm,
    change_note: text(payload.change_note) || '初始版本 v1',
    created_by: actor,
    created_at: now,
  };

  const template = {
    id: templateId,
    code,
    name,
    contract_type: contractType,
    status: targetStatus,
    current_version_id: versionId,
    signing_order: payload.signing_order || 'EMPLOYEE_FIRST',
    enable_cross_page_seal: enableCross,
    cross_page_seal_config: crossCfg,
    sign_anchors: signAnchors,
    default_term_config: defaultTerm,
    allow_manual_select: payload.allow_manual_select !== false,
    updated_at: now,
    updated_by: actor,
    versions: [version],
  };

  state.templates.unshift(template);
  appendAudit(state, actor, targetStatus === 'PUBLISHED' ? 'template.publish' : 'template.create', `${code} (v1)`, `创建合同模板（状态：${TEMPLATE_STATUS_LABELS[targetStatus]}，骑缝章：${enableCross ? '开' : '关'}）`);
  return { state: saveContractCenter(state), template, version };
}

export function publishNewTemplateVersion(templateId, payload, actor = '人事 · 周宁') {
  const state = loadContractCenter();
  const template = state.templates.find(t => t.id === templateId);
  if (!template) throw new Error('合同模板不存在');
  const prevVersion = template.versions.find(v => v.id === template.current_version_id) || template.versions.at(-1);

  const textContent = payload.text_content ?? prevVersion?.text_content ?? '';
  const fileName = payload.file_name || prevVersion?.file_name || `${template.code}.docx`;
  const signAnchors = clone(payload.sign_anchors || template.sign_anchors || DEFAULT_SIGN_ANCHORS);
  const manualVars = (payload.field_mappings || prevVersion?.field_mappings || []).filter(m => m.source === 'manual').map(m => m.var);

  const inspection = payload.inspection || inspectTemplateContent({
    fileName,
    sizeBytes: payload.size_bytes ?? 90000,
    uncompressedBytes: payload.uncompressed_bytes ?? 180000,
    hasVba: Boolean(payload.has_vba),
    textContent,
    signAnchors,
    manualVariables: manualVars,
    pageCount: payload.page_count ?? prevVersion?.page_count ?? 2,
    anchorMultiplier: payload.anchor_multiplier || 1,
  });

  const publishNow = payload.publish_immediately !== false;
  if (publishNow && !inspection.passed) {
    throw new Error(`新版本体检未通过，禁止发布：${inspection.errors.join('；')}`);
  }

  const nextNo = (template.versions.reduce((m, v) => Math.max(m, v.version_no), 0)) + 1;
  const versionId = `${template.id}-v${nextNo}`;
  const now = new Date().toISOString();
  const enableCross = payload.enable_cross_page_seal !== undefined ? Boolean(payload.enable_cross_page_seal) : template.enable_cross_page_seal;
  const crossCfg = clone(payload.cross_page_seal_config || template.cross_page_seal_config || DEFAULT_CROSS_PAGE_CONFIG);
  const defaultTerm = clone(payload.default_term_config || template.default_term_config);

  // Immutable version record — old versions stay untouched!
  const newVersion = {
    id: versionId,
    version_no: nextNo,
    source_file_path: `hr/contract-templates/${template.id}/v${nextNo}/${inspection.fileSha256.slice(0, 16)}.docx`,
    file_name: fileName,
    file_sha256: inspection.fileSha256,
    text_content: textContent,
    page_count: inspection.pageCount,
    declared_variables: inspection.declaredVariables,
    field_mappings: clone(payload.field_mappings?.length ? payload.field_mappings : inspection.fieldMappings),
    detected_anchors: inspection.detectedAnchors,
    sign_anchors_snapshot: signAnchors,
    enable_cross_page_seal_snapshot: enableCross,
    cross_page_seal_config_snapshot: crossCfg,
    default_term_config_snapshot: defaultTerm,
    change_note: text(payload.change_note) || `更新至 v${nextNo}`,
    created_by: actor,
    created_at: now,
  };

  template.versions.push(newVersion);
  if (payload.name) template.name = text(payload.name);
  if (payload.contract_type) template.contract_type = text(payload.contract_type);
  if (payload.allow_manual_select !== undefined) template.allow_manual_select = Boolean(payload.allow_manual_select);
  template.enable_cross_page_seal = enableCross;
  template.cross_page_seal_config = crossCfg;
  template.sign_anchors = signAnchors;
  template.default_term_config = defaultTerm;
  if (publishNow) {
    template.current_version_id = versionId;
    template.status = 'PUBLISHED';
  }
  template.updated_at = now;
  template.updated_by = actor;

  appendAudit(state, actor, 'template.version', `${template.code} (v${nextNo})`, `${publishNow ? '发布新不可变版本' : '保存草稿版本'} v${nextNo}：${newVersion.change_note}`);
  return { state: saveContractCenter(state), template, version: newVersion };
}

export function setTemplateStatus(templateId, nextStatus, actor = '人事 · 周宁') {
  const state = loadContractCenter();
  const template = state.templates.find(t => t.id === templateId);
  if (!template) throw new Error('合同模板不存在');
  if (!['DRAFT', 'PUBLISHED', 'DISABLED'].includes(nextStatus)) throw new Error('状态无效');

  if (nextStatus === 'DISABLED') {
    const activeRules = state.rules.filter(r => r.template_id === templateId && r.is_enabled);
    if (activeRules.length) {
      throw new Error(`该模板仍被 ${activeRules.length} 条启用中的发送规则引用（${activeRules.map(r => r.name).join('、')}），请先停用关联规则后再停用模板`);
    }
  }
  if (nextStatus === 'PUBLISHED') {
    const cur = template.versions.find(v => v.id === template.current_version_id) || template.versions.at(-1);
    const check = inspectTemplateContent({
      fileName: cur?.file_name || `${template.code}.docx`,
      sizeBytes: 50000,
      textContent: cur?.text_content || '',
      signAnchors: cur?.sign_anchors_snapshot || template.sign_anchors,
      manualVariables: (cur?.field_mappings || []).filter(m => m.source === 'manual').map(m => m.var),
      pageCount: cur?.page_count || 1,
    });
    if (!check.passed) throw new Error(`模板体检未通过，无法发布：${check.errors.join('；')}`);
  }

  template.status = nextStatus;
  template.updated_at = new Date().toISOString();
  template.updated_by = actor;
  appendAudit(state, actor, 'template.status', template.code, `状态变更为 ${TEMPLATE_STATUS_LABELS[nextStatus]}`);
  return saveContractCenter(state);
}

export function upsertDispatchRule(payload, actor = '人事 · 周宁') {
  const state = loadContractCenter();
  const name = text(payload.name);
  const scene = text(payload.scene);
  const templateId = text(payload.template_id);
  const priority = Number(payload.priority ?? 100);
  const triggerMode = payload.trigger_mode || 'MANUAL_CONFIRM';

  if (!name) throw new Error('请填写规则名称');
  if (!['ONBOARDING', 'RENEWAL'].includes(scene)) throw new Error('请选择有效触发场景（入职/续签）');
  if (!Number.isInteger(priority) || priority < 1) throw new Error('优先级须为正整数（数字越小越优先）');
  if (!['AUTO_DISPATCH', 'MANUAL_CONFIRM'].includes(triggerMode)) throw new Error('触发模式无效');

  const tpl = state.templates.find(t => t.id === templateId);
  if (!tpl) throw new Error('请选择绑定合同模板');
  if (tpl.status !== 'PUBLISHED') {
    throw new Error(`模板「${tpl.name}」当前状态为「${TEMPLATE_STATUS_LABELS[tpl.status]}」，仅已完成可用（PUBLISHED）的模板可被规则绑定`);
  }

  const salaryMin = payload.salary_min === null || payload.salary_min === undefined || payload.salary_min === '' ? null : Number(payload.salary_min);
  const salaryMax = payload.salary_max === null || payload.salary_max === undefined || payload.salary_max === '' ? null : Number(payload.salary_max);
  if (salaryMin !== null && salaryMax !== null && salaryMax < salaryMin) {
    throw new Error('薪资区间上限不得小于下限');
  }

  const normalized = {
    id: payload.id || makeId('rule'),
    name,
    scene,
    trigger_mode: triggerMode,
    priority,
    is_enabled: payload.is_enabled !== false,
    template_id: templateId,
    template_ids_reserved: [],
    company_ids: [...(payload.company_ids || [])],
    employment_types: [...(payload.employment_types || [])],
    department_ids: [...(payload.department_ids || [])],
    position_ids: [...(payload.position_ids || [])],
    position_keywords: [...(payload.position_keywords || [])].map(text).filter(Boolean),
    pay_unit: text(payload.pay_unit),
    salary_min: salaryMin,
    salary_max: salaryMax,
    updated_at: new Date().toISOString(),
  };
  normalized.condition_fingerprint = computeConditionFingerprint(normalized);

  // 409 Conflict check: same scene + same condition_fingerprint + same priority cannot be simultaneously enabled
  if (normalized.is_enabled) {
    const conflict = state.rules.find(
      r => r.id !== normalized.id && r.is_enabled && r.scene === normalized.scene && r.priority === normalized.priority && r.condition_fingerprint === normalized.condition_fingerprint,
    );
    if (conflict) {
      const err = new Error(`409 规则冲突拦截：同场景、同条件且同优先级（${priority}）下已存在启用规则「${conflict.name}」，请调整优先级或条件后再启用`);
      err.status = 409;
      throw err;
    }
  }

  const idx = state.rules.findIndex(r => r.id === normalized.id);
  if (idx >= 0) {
    state.rules[idx] = normalized;
    appendAudit(state, actor, 'rule.update', name, `更新发送规则（优先级 ${priority}，模式：${TRIGGER_MODE_LABELS[triggerMode]}）`);
  } else {
    state.rules.push(normalized);
    appendAudit(state, actor, 'rule.create', name, `新建发送规则（优先级 ${priority}，绑定模板：${tpl.name}）`);
  }
  return { state: saveContractCenter(state), rule: normalized };
}

export function toggleDispatchRule(ruleId, actor = '人事 · 周宁') {
  const state = loadContractCenter();
  const rule = state.rules.find(r => r.id === ruleId);
  if (!rule) throw new Error('规则不存在');
  const nextEnabled = !rule.is_enabled;
  if (nextEnabled) {
    const tpl = state.templates.find(t => t.id === rule.template_id);
    if (!tpl || tpl.status !== 'PUBLISHED') {
      throw new Error('绑定模板未处于「已完成可用（PUBLISHED）」状态，禁止启用规则');
    }
    const conflict = state.rules.find(
      r => r.id !== rule.id && r.is_enabled && r.scene === rule.scene && r.priority === rule.priority && r.condition_fingerprint === rule.condition_fingerprint,
    );
    if (conflict) {
      const err = new Error(`409 规则冲突拦截：与已启用规则「${conflict.name}」同场景、同条件且同优先级（${rule.priority}）`);
      err.status = 409;
      throw err;
    }
  }
  rule.is_enabled = nextEnabled;
  rule.updated_at = new Date().toISOString();
  appendAudit(state, actor, 'rule.toggle', rule.name, nextEnabled ? '启用规则' : '停用规则');
  return saveContractCenter(state);
}

// ---------------------------------------------------------------------------
// 7. Variable Resolver & Rendered Preview Document Builder
// ---------------------------------------------------------------------------

export function buildPersonRuleContext(person, hrState, centerState, renewal = null) {
  const extra = centerState.personExtras?.[person.id] || {};
  const companyId = person.company_id || extra.company_id || 'comp-cq-muchen';
  const entity = centerState.entities.find(e => e.company_id === companyId) || null;
  const dept = hrState.departments.find(d => d.id === person.departmentId);
  const pos = hrState.positions.find(p => p.id === person.positionId);
  const offerLookup = selectLatestApprovedOffer(centerState.offerSnapshots, person.recruitmentNo);
  const offerParsed = offerLookup.parsed;

  let payUnit = '';
  let baseSalary = null;
  if (renewal) {
    payUnit = renewal.unit === '元/天' ? 'DAILY' : renewal.unit === '元/小时' ? 'HOURLY' : 'MONTHLY';
    baseSalary = Number(renewal.salary) > 0 ? Number(renewal.salary) : null;
  } else if (offerParsed?.eligible && offerParsed.valid) {
    payUnit = offerParsed.payUnit;
    baseSalary = payUnit === 'DAILY' ? offerParsed.dailyPay : payUnit === 'HOURLY' ? offerParsed.hourlyPay : offerParsed.regularTotal;
  } else if (person.employeeType?.includes('实习')) {
    payUnit = 'DAILY';
    baseSalary = Number(person.compensation?.salary) || null;
  } else if (person.compensation?.salary) {
    payUnit = 'MONTHLY';
    baseSalary = Number(person.compensation.salary) || null;
  }

  return {
    person_id: person.id,
    company_id: companyId,
    company_name: entity?.company_name || '未配置主体',
    employment_type: person.employeeType || '',
    department_id: person.departmentId || '',
    department_name: dept?.name || '',
    position_id: person.positionId || '',
    position_name: pos?.name || person.appliedPosition || '',
    offer_position_info: offerParsed?.positionInfo || '',
    pay_unit: payUnit,
    base_salary: baseSalary,
    offerLookup,
    entity,
  };
}

export function resolveTemplateFieldsForPerson({
  person,
  version,
  hrState,
  centerState,
  entrySource = 'ONBOARDING_LIST',
  renewal = null,
  overrides = {},
}) {
  const ctx = buildPersonRuleContext(person, hrState, centerState, renewal);
  const extra = centerState.personExtras?.[person.id] || {};
  const entity = ctx.entity;
  const dept = hrState.departments.find(d => d.id === person.departmentId);
  const pos = hrState.positions.find(p => p.id === person.positionId);
  const loc = hrState.locations.find(l => l.id === person.locationId);
  const intake = (hrState.intakes || []).find(i => i.candidateId === person.id || (person.recruitmentNo && text(i.values?.recruitmentNo) === text(person.recruitmentNo)));

  const phone = overrides['手机号'] ?? (extra.phone || (/^1\d{10}$/.test(text(person.phone)) ? text(person.phone) : '') || (/^1\d{10}$/.test(text(intake?.values?.phone)) ? text(intake.values.phone) : ''));
  const idNumber = overrides['身份证号'] ?? (extra.idNumber || (intake?.values?.idNumber && !intake.values.idNumber.startsWith('DEMO-') ? intake.values.idNumber : ''));
  const address = overrides['通讯地址'] ?? (extra.address || (intake?.values?.address && intake.values.address !== '联系地址' ? intake.values.address : ''));

  const termCfg = version?.default_term_config_snapshot || { contract_years: 3, probation_months: 3 };
  const rawYears = overrides['合同年限'] !== undefined && overrides['合同年限'] !== '' ? overrides['合同年限'] : termCfg.contract_years ?? 3;
  const rawProbMonths = overrides['试用期月数'] !== undefined && overrides['试用期月数'] !== '' ? overrides['试用期月数'] : termCfg.probation_months ?? 0;
  const defaultStartIso = entrySource === 'RENEWAL_LIST' && renewal?.oldEnd && dateValid(renewal.oldEnd)
    ? nextDay(renewal.oldEnd, 1)
    : (person.entryDate || person.arrivalDate || beijingToday());
  const rawStart = overrides['合同开始日期'] || defaultStartIso;
  const computedDates = computeContractDates({ startDate: rawStart, contractYears: rawYears, probationMonths: rawProbMonths });

  const startDateDisplay = overrides['合同开始日期'] ? formatChineseDate(overrides['合同开始日期']) : computedDates.startCn;
  const endDateDisplay = overrides['合同结束日期'] ? formatChineseDate(overrides['合同结束日期']) : computedDates.endCn;
  const probStartDisplay = overrides['试用期开始日期'] ? formatChineseDate(overrides['试用期开始日期']) : computedDates.probationStartCn;
  const probEndDisplay = overrides['试用期结束日期'] ? formatChineseDate(overrides['试用期结束日期']) : computedDates.probationEndCn;

  const offerParsed = ctx.offerLookup?.parsed;
  const mappingsByVar = Object.fromEntries((version?.field_mappings || []).map(m => [m.var, m]));
  const formatPamComponent = (val, wasSlash, varName) => {
    const emptyPref = mappingsByVar[varName]?.empty_display || '0';
    if (wasSlash && emptyPref === '/') return '/';
    return formatMoney(val ?? 0);
  };

  let regularSalary = '';
  let probationSalary = '';
  let pVal = '';
  let aVal = '';
  let mVal = '';
  let dailyPay = '';
  let hourlyPay = '';

  if (entrySource === 'RENEWAL_LIST' && renewal) {
    if (renewal.unit === '元/天') {
      dailyPay = Number(renewal.salary) > 0 ? formatMoney(renewal.salary) : '';
    } else if (renewal.unit === '元/小时') {
      hourlyPay = Number(renewal.salary) > 0 ? formatMoney(renewal.salary) : '';
    } else {
      regularSalary = Number(renewal.salary) > 0 ? formatMoney(renewal.salary) : '';
      pVal = regularSalary;
      aVal = '0';
      mVal = '0';
    }
  } else if (offerParsed?.eligible && offerParsed.valid) {
    regularSalary = offerParsed.regularTotal > 0 ? formatMoney(offerParsed.regularTotal) : '';
    probationSalary = offerParsed.probationTotal > 0 ? formatMoney(offerParsed.probationTotal) : '';
    pVal = formatPamComponent(offerParsed.regularP, offerParsed.regularPWasSlash, 'P基础底薪');
    aVal = formatPamComponent(offerParsed.regularA, offerParsed.regularAWasSlash, 'A能力补贴');
    mVal = formatPamComponent(offerParsed.regularM, offerParsed.regularMWasSlash, 'M管理责任补贴');
    dailyPay = offerParsed.dailyPay ? formatMoney(offerParsed.dailyPay) : '';
    hourlyPay = offerParsed.hourlyPay ? formatMoney(offerParsed.hourlyPay) : '';
  }

  // Apply explicit overrides and recompute uppercase
  if (overrides['转正基本工资'] !== undefined) regularSalary = text(overrides['转正基本工资']);
  if (overrides['试用期基本工资'] !== undefined) probationSalary = text(overrides['试用期基本工资']);
  if (overrides['P基础底薪'] !== undefined) pVal = text(overrides['P基础底薪']);
  if (overrides['A能力补贴'] !== undefined) aVal = text(overrides['A能力补贴']);
  if (overrides['M管理责任补贴'] !== undefined) mVal = text(overrides['M管理责任补贴']);
  if (overrides['日薪'] !== undefined) dailyPay = text(overrides['日薪']);
  if (overrides['时薪'] !== undefined) hourlyPay = text(overrides['时薪']);

  const probationUpper = probationSalary && Number(probationSalary) > 0 ? toChineseCurrencyUpper(Number(probationSalary)) : '';
  const empType = person.employeeType || '';

  const allValues = {
    公司名称: entity?.company_name || '',
    法定代表人: entity?.legal_representative || '',
    公司注册地址: entity?.registered_address || '',
    员工姓名: person.name || '',
    员工编号: person.employeeNo || '',
    手机号: phone,
    身份证号: idNumber,
    通讯地址: address,
    岗位名称: overrides['岗位名称'] ?? (pos?.name || person.appliedPosition || ''),
    所属部门: overrides['所属部门'] ?? (dept?.name || ''),
    工作地点: overrides['工作地点'] ?? (loc?.name || ''),
    入职日期: formatChineseDate(person.entryDate || person.arrivalDate || beijingToday()),
    合同年限: String(rawYears ?? ''),
    合同开始日期: startDateDisplay,
    合同结束日期: endDateDisplay,
    试用期月数: String(rawProbMonths ?? '0'),
    试用期开始日期: probStartDisplay || (Number(rawProbMonths) === 0 ? '无试用期' : ''),
    试用期结束日期: probEndDisplay || (Number(rawProbMonths) === 0 ? '无试用期' : ''),
    转正基本工资: regularSalary,
    试用期基本工资: probationSalary,
    试用期基本工资大写: probationUpper,
    P基础底薪: pVal,
    A能力补贴: aVal,
    M管理责任补贴: mVal,
    日薪: dailyPay,
    时薪: hourlyPay,
    全职勾选: empType === '全职' ? '☑' : '☐',
    实习勾选: empType.includes('实习') ? '☑' : '☐',
    兼职勾选: empType.includes('兼职') ? '☑' : '☐',
    劳务勾选: empType.includes('劳务') ? '☑' : '☐',
  };

  // Merge any manual custom variables
  for (const [k, v] of Object.entries(overrides || {})) {
    if (!(k in allValues)) allValues[k] = text(v);
  }

  const declared = version?.declared_variables || [];
  const resolvedFields = {};
  const missingFields = [];

  for (const varName of declared) {
    const mapping = mappingsByVar[varName] || VARIABLE_BY_KEY[varName] || { required: true };
    const val = text(allValues[varName] ?? mapping.default_value ?? '');
    resolvedFields[varName] = val;
    const isProbZero = Number(rawProbMonths) === 0 && ['试用期开始日期', '试用期结束日期', '试用期基本工资', '试用期基本工资大写'].includes(varName);
    if (mapping.required && !val && !isProbZero) {
      missingFields.push(varName);
    }
    if (varName === '转正基本工资' && val && Number(val) <= 0) {
      if (!missingFields.includes(varName)) missingFields.push(varName);
    }
  }

  return {
    ctx,
    resolvedFields,
    missingFields,
    computedDates,
    allValues,
  };
}

export function renderContractPreviewData({ template, version, fields = {}, entity = null }) {
  const raw = version?.text_content || '';
  const merged = {};
  for (const v of version?.declared_variables || []) {
    merged[v] = text(fields[v]) || VARIABLE_BY_KEY[v]?.mockValue || `【${v}待填】`;
  }
  const renderedText = raw.replace(/\{\{([\s\S]*?)\}\}/g, (_, key) => {
    const k = key.trim();
    return merged[k] ?? `【${k}】`;
  });
  const pageCount = version?.page_count || 1;
  const crossRequested = Boolean(version?.enable_cross_page_seal_snapshot ?? template?.enable_cross_page_seal);
  const crossApplied = crossRequested && pageCount >= 2;
  const crossSkipNote = crossRequested && pageCount < 2
    ? '单页 PDF（1 页）已自动跳过骑缝章，避免法大大接口拒单'
    : crossApplied
      ? `已启用企业骑缝章（共 ${pageCount} 页，右侧边缘居中 position_y_ratio=${version?.cross_page_seal_config_snapshot?.position_y_ratio ?? 0.5}）`
      : '模板未开启企业骑缝章';

  return {
    title: template?.name || '合同预览',
    code: template?.code || '',
    versionNo: version?.version_no || 1,
    contractType: template?.contract_type || '',
    fileName: version?.file_name || '',
    pageCount,
    renderedText,
    fields: merged,
    anchors: version?.detected_anchors || {},
    signingOrderText: '员工先签（短信实名签 orderNo=1） → 企业自动静默盖章（orderNo=2，autoFinish=true）',
    crossRequested,
    crossApplied,
    crossSkipNote,
    entityName: entity?.company_name || merged['公司名称'] || '重庆沐晨人工智能科技有限公司',
    sealId: entity?.default_seal_id || 'SEAL_DEFAULT',
    crossSealId: entity?.cross_page_seal_id || entity?.default_seal_id || 'SEAL_DEFAULT',
  };
}

// ---------------------------------------------------------------------------
// 8. 3-Entry Batch Preflight, Dispatch, Progress Simulation & External Claim
// ---------------------------------------------------------------------------

function checkInFlightConflict(hrState, entrySource, personId, onboardingId, renewalId, contractType) {
  const contracts = (hrState.personnelContracts || []).filter(c => !c.deleted);
  const isInFlight = c => ['launch_pending', 'signing', 'needs_review'].includes(c.fadadaState) || (c.signed === false && !!c.taskId);
  const mainTypes = new Set(['劳动合同', '劳务合同', '实习生协议', '兼职劳务合同']);

  if (entrySource === 'ONBOARDING_LIST') {
    const hit = contracts.find(c =>
      c.personId === personId
      && (c.onboardingId === onboardingId || (!c.onboardingId && mainTypes.has(c.type)))
      && (isInFlight(c) || c.signed === true),
    );
    if (hit) {
      return `已有${hit.signed === true ? '已签' : '在途'}主合同（${hit.number || hit.taskId || hit.id}），防重发硬拦截`;
    }
  } else if (entrySource === 'RENEWAL_LIST') {
    const hit = contracts.find(c =>
      c.personId === personId
      && c.renewalId === renewalId
      && (isInFlight(c) || c.signed === true),
    );
    if (hit) {
      return `该续签单已存在${hit.signed === true ? '已签' : '在途'}续签合同（${hit.number || hit.taskId || hit.id}），防重发硬拦截`;
    }
  } else if (entrySource === 'CONTRACT_MANAGEMENT') {
    const hit = contracts.find(c =>
      c.personId === personId
      && c.type === contractType
      && isInFlight(c),
    );
    if (hit) {
      return `同人员同合同类型（${contractType}）存在在途合同（${hit.taskId || hit.id}），防重发硬拦截`;
    }
  }
  return '';
}

export function preflightBatchDispatch({
  entry_source,
  items = [],
  selection_mode = 'UNIFIED_TEMPLATE',
  template_id = '',
  overrides_by_key = {},
  template_overrides_by_key = {},
  hrState = loadHr(),
  centerState = loadContractCenter(),
}) {
  if (!ALLOWED_BATCH_ENTRIES.includes(entry_source)) {
    throw new Error(`不允许的批量发单入口「${entry_source}」（人员主库禁止开放批量发单）`);
  }
  if (!items.length) throw new Error('请至少勾选 1 名人员');
  if (items.length > MAX_BATCH_ITEMS) throw new Error(`单次批量发单上限为 ${MAX_BATCH_ITEMS} 人`);

  const scene = entry_source === 'RENEWAL_LIST' ? 'RENEWAL' : 'ONBOARDING';
  const unifiedTpl = template_id ? centerState.templates.find(t => t.id === template_id && t.status === 'PUBLISHED') : null;
  const renewals = hrState.renewals || [];
  const results = [];

  for (const item of items) {
    const rowKey = item.key || `${item.person_id}:${item.onboarding_id || item.renewal_id || 'cm'}`;
    const person = hrState.people.find(p => p.id === item.person_id);
    if (!person) {
      results.push({ rowKey, person_id: item.person_id, ready: false, blocking_errors: ['人员记录不存在'], missing_fields: [], resolved_fields: {} });
      continue;
    }
    const renewal = item.renewal_id ? renewals.find(r => r.id === item.renewal_id) : null;
    const ruleCtx = buildPersonRuleContext(person, hrState, centerState, renewal);

    let chosenTemplate = null;
    let chosenVersion = null;
    let matchedRule = null;
    const overrideTplId = template_overrides_by_key[rowKey];
    if (overrideTplId) {
      chosenTemplate = centerState.templates.find(t => t.id === overrideTplId && t.status === 'PUBLISHED') || null;
      chosenVersion = chosenTemplate?.versions?.find(v => v.id === chosenTemplate.current_version_id) || chosenTemplate?.versions?.at(-1) || null;
    } else if (selection_mode === 'UNIFIED_TEMPLATE') {
      chosenTemplate = unifiedTpl;
      chosenVersion = chosenTemplate?.versions?.find(v => v.id === chosenTemplate.current_version_id) || chosenTemplate?.versions?.at(-1) || null;
    } else {
      const m = matchDispatchRule(centerState, scene, ruleCtx, hrState.departments);
      if (m.matched) {
        chosenTemplate = m.template;
        chosenVersion = m.version;
        matchedRule = m.rule;
      }
    }

    const blockingErrors = [];
    // 1. Person status check
    const departed = person.resignation?.status === '通过' && !person.resignation.cancelled && person.resignation.effectiveDate < beijingToday();
    if (departed || person.terminated || person.abandoned) {
      blockingErrors.push('员工已离职或本次入职办理已终止，禁止发起合同');
    }

    // 2. Signing entity check (C3 hard block, NEVER fallback to parent company!)
    const entity = ruleCtx.entity;
    if (!entity || !entity.is_enabled || !entity.silent_sign_enabled) {
      blockingErrors.push(`签约主体「${entity?.company_name || ruleCtx.company_id}」未启用或未开通法大大企业静默签授权，硬拦截（严禁错盖其他公司公章）`);
    }

    // 3. Template selection check
    if (!chosenTemplate || !chosenVersion) {
      blockingErrors.push(selection_mode === 'RULE_MATCHED' ? '未命中任何启用发送规则，请为该员工手动选择合同模板' : '请先选择有效的已完成合同模板');
    }

    // 4. Offer compensation parse check (for onboarding / monthly labor contracts)
    const offerParsed = ruleCtx.offerLookup?.parsed;
    if (entry_source === 'ONBOARDING_LIST' && offerParsed && offerParsed.eligible && !offerParsed.valid) {
      blockingErrors.push(`Offer 审批表薪酬解析失败：${offerParsed.errors.join('；')}`);
    }
    if (entry_source === 'ONBOARDING_LIST' && offerParsed && !offerParsed.eligible && person.employeeType === '全职') {
      blockingErrors.push(offerParsed.reason);
    }

    // 5. In-flight duplicate check (Section 9.2)
    if (chosenTemplate) {
      const dupErr = checkInFlightConflict(
        hrState,
        entry_source,
        person.id,
        item.onboarding_id || `onboarding-${person.id}`,
        item.renewal_id || null,
        chosenTemplate.contract_type,
      );
      if (dupErr) blockingErrors.push(dupErr);
    }

    // 6. Field resolution
    const overrides = overrides_by_key[rowKey] || {};
    const resolved = chosenVersion
      ? resolveTemplateFieldsForPerson({ person, version: chosenVersion, hrState, centerState, entrySource: entry_source, renewal, overrides })
      : { resolvedFields: {}, missingFields: [], computedDates: {} };

    // Phone required for Fadada SMS real-name sign
    if (!resolved.resolvedFields['手机号'] && !/^1\d{10}$/.test(text(overrides['手机号'] || centerState.personExtras?.[person.id]?.phone))) {
      blockingErrors.push('缺少有效 11 位手机号，无法发起法大大短信实名签署');
    }

    const ready = blockingErrors.length === 0 && resolved.missingFields.length === 0;

    results.push({
      rowKey,
      person_id: person.id,
      person_name: person.name,
      employee_no: person.employeeNo,
      employment_type: person.employeeType,
      department_name: ruleCtx.department_name,
      position_name: ruleCtx.position_name,
      company_id: ruleCtx.company_id,
      company_name: entity?.company_name || '未配置主体',
      onboarding_id: item.onboarding_id || (entry_source === 'ONBOARDING_LIST' ? `onboarding-${person.id}` : null),
      renewal_id: item.renewal_id || null,
      template_id: chosenTemplate?.id || '',
      template_name: chosenTemplate?.name || '',
      contract_type: chosenTemplate?.contract_type || '',
      template_version_id: chosenVersion?.id || '',
      template_version_no: chosenVersion?.version_no || null,
      page_count: chosenVersion?.page_count || 0,
      cross_page_seal_enabled: Boolean(chosenVersion?.enable_cross_page_seal_snapshot),
      cross_page_seal_applied: Boolean(chosenVersion?.enable_cross_page_seal_snapshot) && (chosenVersion?.page_count || 0) >= 2,
      matched_rule_id: matchedRule?.id || null,
      matched_rule_name: matchedRule?.name || '',
      offer_status: offerParsed ? (offerParsed.eligible ? (offerParsed.valid ? '审批通过 · 已清洗' : '薪资解析异常') : `审批${offerParsed.approvalStatus || '未通过'}`) : '无Offer记录',
      offer_warning: ruleCtx.offerLookup?.warning || '',
      resolved_fields: resolved.resolvedFields,
      missing_fields: resolved.missingFields,
      blocking_errors: blockingErrors,
      field_overrides: clone(overrides),
      ready,
    });
  }

  return {
    entry_source,
    selection_mode,
    total: results.length,
    ready_count: results.filter(r => r.ready).length,
    issue_count: results.filter(r => !r.ready).length,
    items: results,
  };
}

export function dispatchContractBatch({
  idempotency_key,
  entry_source,
  selection_mode = 'UNIFIED_TEMPLATE',
  default_template_id = null,
  skip_blocked = false,
  items = [],
  actor = '人事 · 周宁',
}) {
  if (!ALLOWED_BATCH_ENTRIES.includes(entry_source)) {
    throw new Error('不允许的批量发单入口（人员主库禁止开放）');
  }
  if (!text(idempotency_key)) throw new Error('缺少幂等键 idempotency_key');

  const centerState = loadContractCenter();
  const existingBatch = centerState.batches.find(b => b.idempotency_key === idempotency_key);
  if (existingBatch) return { batch: existingBatch, deduplicated: true, state: centerState };

  const hrState = loadHr();
  // Server-side re-validation
  const overridesByKey = {};
  const templateOverridesByKey = {};
  const preItems = items.map(it => {
    const key = it.rowKey || `${it.person_id}:${it.onboarding_id || it.renewal_id || 'cm'}`;
    overridesByKey[key] = it.field_overrides || {};
    if (it.template_id) templateOverridesByKey[key] = it.template_id;
    return { key, person_id: it.person_id, onboarding_id: it.onboarding_id, renewal_id: it.renewal_id };
  });

  const preflight = preflightBatchDispatch({
    entry_source,
    items: preItems,
    selection_mode,
    template_id: default_template_id,
    overrides_by_key: overridesByKey,
    template_overrides_by_key: templateOverridesByKey,
    hrState,
    centerState,
  });

  if (preflight.issue_count > 0 && !skip_blocked) {
    throw new Error(`存在 ${preflight.issue_count} 名缺项或阻断人员，请先补全或勾选「仅发送信息齐全人员，跳过其余人员」`);
  }
  if (preflight.ready_count === 0) {
    throw new Error('当前没有信息齐全且可执行发送的人员');
  }

  const now = new Date().toISOString();
  const batchId = makeId('batch');
  const batchItems = [];
  const newContracts = [];

  for (const row of preflight.items) {
    const srcItem = items.find(i => (i.rowKey || `${i.person_id}:${i.onboarding_id || i.renewal_id || 'cm'}`) === row.rowKey) || {};
    if (!row.ready) {
      batchItems.push({
        id: makeId('bitem'),
        person_id: row.person_id,
        person_name: row.person_name,
        employee_no: row.employee_no,
        onboarding_id: row.onboarding_id,
        renewal_id: row.renewal_id,
        template_id: row.template_id,
        template_name: row.template_name,
        template_version_id: row.template_version_id,
        template_version_no: row.template_version_no,
        matched_rule_id: row.matched_rule_id,
        matched_rule_name: row.matched_rule_name,
        contract_id: null,
        sign_task_id: '',
        launch_reference: '',
        item_status: 'SKIPPED',
        cross_page_seal_applied: false,
        error_code: 'PREFLIGHT_BLOCKED',
        error_message: [...row.blocking_errors, ...(row.missing_fields.length ? [`缺少字段：${row.missing_fields.join('、')}`] : [])].join('；'),
        field_overrides: row.field_overrides,
        rendered_fields: row.resolved_fields,
        updated_at: now,
      });
      continue;
    }

    const contractId = makeId('pc-word');
    const launchRef = `LREF-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const signTaskId = `FDD-${beijingToday().replace(/-/g, '')}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    const startIso = parseToIsoDate(row.resolved_fields['合同开始日期']) || beijingToday();
    const endIso = parseToIsoDate(row.resolved_fields['合同结束日期']) || '';
    const manualKeys = Object.keys(row.field_overrides || {}).filter(k => text(row.field_overrides[k]) !== '');

    const contractRecord = {
      id: contractId,
      personId: row.person_id,
      employeeNo: row.employee_no,
      onboardingId: row.onboarding_id,
      renewalId: row.renewal_id,
      checklistId: row.onboarding_id || `onboarding-${row.person_id}`,
      type: row.contract_type,
      number: `HT-${beijingToday().replace(/-/g, '')}-${String(Math.floor(100 + Math.random() * 900))}`,
      form: '电子合同',
      owner: row.company_name,
      termType: endIso ? '固定期限' : '无固定期限',
      startDate: startIso,
      endDate: endIso,
      signed: false,
      signedAt: '',
      taskId: signTaskId,
      fadadaState: 'signing',
      launchReference: launchRef,
      renderMode: 'word_pdf',
      templateId: row.template_id,
      templateName: row.template_name,
      templateVersionId: row.template_version_id,
      templateVersionNo: row.template_version_no,
      dispatchRuleId: row.matched_rule_id,
      dispatchRuleName: row.matched_rule_name,
      dispatchBatchId: batchId,
      crossPageSealApplied: row.cross_page_seal_applied,
      renderedFields: clone(row.resolved_fields),
      manualOverrideKeys: manualKeys,
      templateSwitchReason: text(srcItem.template_switch_reason),
      source: `批量发单（${ENTRY_SOURCE_LABELS[entry_source]}）`,
      evidence: `模板 ${row.template_name} v${row.template_version_no} 发射（批次 ${batchId}）`,
      files: [],
      archiveError: '员工签署并企业静默盖章完成后自动归档 PDF',
      deleted: false,
      version: 1,
      history: [{ at: now, actor, type: 'contract.batch_dispatch', reason: `批量发单（v${row.template_version_no}，${row.cross_page_seal_applied ? '含骑缝章' : '无骑缝章'}）`, before: null, version: 1 }],
      sensitivities: ['identity', 'salary'],
    };
    newContracts.push(contractRecord);

    batchItems.push({
      id: makeId('bitem'),
      person_id: row.person_id,
      person_name: row.person_name,
      employee_no: row.employee_no,
      onboarding_id: row.onboarding_id,
      renewal_id: row.renewal_id,
      template_id: row.template_id,
      template_name: row.template_name,
      template_version_id: row.template_version_id,
      template_version_no: row.template_version_no,
      matched_rule_id: row.matched_rule_id,
      matched_rule_name: row.matched_rule_name,
      contract_id: contractId,
      sign_task_id: signTaskId,
      launch_reference: launchRef,
      item_status: 'SENT_TO_FADADA',
      cross_page_seal_applied: row.cross_page_seal_applied,
      page_count: row.page_count,
      error_code: '',
      error_message: '',
      field_overrides: row.field_overrides,
      rendered_fields: row.resolved_fields,
      manual_override_keys: manualKeys,
      template_switch_reason: text(srcItem.template_switch_reason),
      updated_at: now,
    });
  }

  // Persist contracts into hrWorkspace WITHOUT mutating person master fields (TC-06!)
  if (newContracts.length) {
    const latestHr = loadHr();
    updateHrWorkspace(current => {
      const nextHr = clone(current);
      nextHr.personnelContracts ||= [];
      for (const c of newContracts) {
        nextHr.personnelContracts.unshift(c);
        // Only link taskId on onboarding / renewal status tracking, NEVER mutate person profile fields!
        const person = nextHr.people.find(p => p.id === c.personId);
        if (person && entry_source === 'ONBOARDING_LIST') {
          person.contractTaskId = c.taskId;
          person.contractTaskStatus = '签署中（员工待签 → 企业静默签）';
        }
        if (c.renewalId && Array.isArray(nextHr.renewals)) {
          const rn = nextHr.renewals.find(r => r.id === c.renewalId);
          if (rn && !['已完成', '不续签'].includes(rn.status)) {
            rn.taskId = c.taskId;
            rn.status = '签署中';
            rn.signProgress = '待员工签署（签完自动企业静默盖章）';
            rn.history ||= [];
            rn.history.push({ at: now, actor, action: 'issue', reason: `批量发单 ${batchId}（v${c.templateVersionNo}）`, round: rn.round || 1 });
          }
        }
      }
      return nextHr;
    }, latestHr.revision);
  }

  const batch = {
    id: batchId,
    idempotency_key,
    entry_source,
    selection_mode,
    default_template_id,
    created_by: actor,
    created_at: now,
    signing_mode: centerState.signing_mode,
    items: batchItems,
  };

  centerState.batches.unshift(batch);
  appendAudit(
    centerState,
    actor,
    'batch.dispatch',
    batchId,
    `来源：${ENTRY_SOURCE_LABELS[entry_source]}，共 ${batchItems.length} 人（成功发射 ${newContracts.length} 人，跳过 ${batchItems.length - newContracts.length} 人）`,
  );
  return { batch, deduplicated: false, state: saveContractCenter(centerState) };
}

export function simulateBatchItemEvent(batchId, itemId, eventType, actor = '系统回调（法大大）') {
  const centerState = loadContractCenter();
  const batch = centerState.batches.find(b => b.id === batchId);
  if (!batch) throw new Error('批次不存在');
  const item = batch.items.find(i => i.id === itemId);
  if (!item) throw new Error('批次明细不存在');

  const now = new Date().toISOString();
  if (eventType === 'employee_signed_complete') {
    if (!['SENT_TO_FADADA', 'QUEUED', 'RENDERING'].includes(item.item_status)) {
      throw new Error('仅已发法大大签署中的任务可触发员工签署与企业静默盖章完结');
    }
    item.item_status = 'SIGNED';
    item.error_code = '';
    item.error_message = '';
    item.updated_at = now;

    // Archive PDF & update EmploymentContract + onboarding/renewal status
    const latestHr = loadHr();
    updateHrWorkspace(current => {
      const nextHr = clone(current);
      const contract = (nextHr.personnelContracts || []).find(c => c.id === item.contract_id);
      if (contract) {
        contract.signed = true;
        contract.signedAt = now;
        contract.fadadaState = 'signed';
        contract.archiveError = '';
        contract.files = [
          {
            name: `${contract.employeeNo}_${contract.number}_已盖章${item.cross_page_seal_applied ? '_含骑缝章' : ''}.pdf`,
            url: '/personnel-contract-preview.pdf',
            version: 1,
            at: now,
            source: `法大大员工签+企业静默盖章自动归档（${item.sign_task_id}）`,
          },
        ];
        contract.version = (contract.version || 1) + 1;
        contract.history ||= [];
        contract.history.push({ at: now, actor, type: 'contract.signed_archive', reason: `员工实名签完 → 企业自动静默盖章${item.cross_page_seal_applied ? '+骑缝章' : ''}并回档 TOS`, before: null, version: contract.version });

        const person = nextHr.people.find(p => p.id === contract.personId);
        if (person && contract.onboardingId) {
          person.contractSigned = true;
          person.contractTaskStatus = '已签署并归档';
          if (person.masterCreated) person.checklistCompleted = true;
        }
        if (contract.renewalId && Array.isArray(nextHr.renewals)) {
          const rn = nextHr.renewals.find(r => r.id === contract.renewalId);
          if (rn) {
            rn.status = '已完成';
            rn.signProgress = '员工已签 · 企业静默盖章完结';
            rn.signedAt = now;
            rn.newContractId = contract.id;
            rn.number = contract.number;
            rn.archiveStatus = '已归档';
            rn.exception = '';
          }
        }
      }
      return nextHr;
    }, latestHr.revision);

    appendAudit(centerState, actor, 'fadada.webhook_signed', item.sign_task_id, `${item.person_name} 签署完成，企业自动静默盖章${item.cross_page_seal_applied ? '+骑缝章' : ''}并归档 PDF`);
  } else if (eventType === 'stage_b_timeout') {
    // TC-08: Stage B timeout MUST stop retry & turn to needs_review (no double dispatch!)
    item.item_status = 'NEEDS_REVIEW';
    item.error_code = 'STAGE_B_TIMEOUT_NO_RETRY';
    item.error_message = '阶段 B 调 /sign-task/create 网络超时：已停止自动重试防止双发，已推送飞书告警等待 HR 核实后再认领或确认放行';
    item.updated_at = now;

    const latestHr = loadHr();
    updateHrWorkspace(current => {
      const nextHr = clone(current);
      const contract = (nextHr.personnelContracts || []).find(c => c.id === item.contract_id);
      if (contract) {
        contract.fadadaState = 'needs_review';
        contract.archiveError = item.error_message;
      }
      return nextHr;
    }, latestHr.revision);

    appendAudit(centerState, '系统容错红线', 'fadada.needs_review', item.launch_reference || item.id, `${item.person_name} 阶段B超时转 needs_review，已阻断自动重试`);
  } else if (eventType === 'confirm_release_retry') {
    if (item.item_status !== 'NEEDS_REVIEW') throw new Error('仅异常待人工核对状态可放行重发');
    item.item_status = 'SENT_TO_FADADA';
    item.error_code = '';
    item.error_message = '';
    item.launch_reference = `LREF-RETRY-${Date.now().toString(36).toUpperCase()}`;
    item.updated_at = now;
    appendAudit(centerState, actor, 'batch.manual_release', item.id, `HR 核实法大大后台未生成重复任务后手工放行重发（${item.person_name}）`);
  } else {
    throw new Error('未知模拟事件类型');
  }

  return saveContractCenter(centerState);
}

export function claimExternalFadadaContract({ person_id, sign_task_id, reason, onboarding_id = null, renewal_id = null, actor = '人事 · 周宁' }) {
  const centerState = loadContractCenter();
  const hrState = loadHr();
  const taskId = text(sign_task_id);
  if (!person_id) throw new Error('请选择关联人员');
  if (!taskId) throw new Error('请填写法大大 signTaskId');
  if (!text(reason)) throw new Error('请填写认领原因');

  const person = hrState.people.find(p => p.id === person_id);
  if (!person) throw new Error('人员不存在');

  // Check duplicate binding
  const alreadyBound = (hrState.personnelContracts || []).find(c => !c.deleted && c.taskId === taskId);
  if (alreadyBound) {
    throw new Error(`该法大大任务号 ${taskId} 已绑定合同「${alreadyBound.number || alreadyBound.id}」，禁止重复认领`);
  }

  const ext = centerState.externalFadadaPool.find(e => e.sign_task_id === taskId);
  if (!ext) {
    throw new Error(`法大大 get_task_detail 未查到任务号 ${taskId}（可试用示例任务号：${centerState.externalFadadaPool.map(e => e.sign_task_id).join(' / ')}）`);
  }

  // 3-element verification: company + not duplicate + signer name/phone match
  const personCompanyId = person.company_id || centerState.personExtras?.[person.id]?.company_id || 'comp-cq-muchen';
  if (ext.company_id !== personCompanyId) {
    const expectedName = centerState.entities.find(e => e.company_id === personCompanyId)?.company_name || personCompanyId;
    throw new Error(`三要素校验失败（企业主体不一致）：法大大任务主体为「${ext.company_name}」，人员归属主体为「${expectedName}」`);
  }
  const personPhone = centerState.personExtras?.[person.id]?.phone || text(person.phone);
  if (ext.signer_name !== person.name || (ext.signer_phone && personPhone && ext.signer_phone !== personPhone)) {
    throw new Error(`三要素校验失败（签署人姓名/手机号不一致）：法大大签署人为「${ext.signer_name} / ${ext.signer_phone}」，当前人员为「${person.name} / ${personPhone || '未录入'}」`);
  }

  const now = new Date().toISOString();
  const contractId = makeId('pc-ext');
  const isSigned = ext.status === 'signed';
  const newContract = {
    id: contractId,
    personId: person.id,
    employeeNo: person.employeeNo,
    onboardingId: onboarding_id,
    renewalId: renewal_id,
    checklistId: onboarding_id || person.checklistId || `onboarding-${person.id}`,
    type: ext.contract_type,
    number: `EXT-${taskId.slice(-6)}`,
    form: '电子合同',
    owner: ext.company_name,
    termType: ext.end_date ? '固定期限' : '无固定期限',
    startDate: ext.start_date || beijingToday(),
    endDate: ext.end_date || '',
    signed: isSigned,
    signedAt: isSigned ? ext.signed_at : '',
    taskId,
    fadadaState: isSigned ? 'signed' : 'signing',
    renderMode: 'external_claimed',
    source: '法大大外部直签认领',
    evidence: `外部法大大任务 ${taskId} 认领归档：${text(reason)}`,
    files: isSigned
      ? [{ name: `${person.employeeNo}_${taskId}_外部认领原件.pdf`, url: '/personnel-contract-preview.pdf', version: 1, at: now, source: `法大大外部认领（${taskId}）` }]
      : [],
    archiveError: isSigned ? '' : '签署中，待法大大回调后自动下载归档 PDF',
    deleted: false,
    version: 1,
    history: [{ at: now, actor, type: 'contract.external_claim', reason: text(reason), before: null, version: 1 }],
    sensitivities: ['identity', 'salary'],
  };

  updateHrWorkspace(current => {
    const nextHr = clone(current);
    nextHr.personnelContracts ||= [];
    nextHr.personnelContracts.unshift(newContract);
    if (isSigned) {
      const p = nextHr.people.find(row => row.id === person.id);
      if (p) {
        p.contractSigned = true;
        p.contractTaskId = taskId;
        p.contractTaskStatus = '外部认领已归档';
      }
    }
    return nextHr;
  }, hrState.revision);

  appendAudit(centerState, actor, 'contract.claim_external', taskId, `认领法大大外部合同并建档（${person.name} · ${ext.contract_type}）`);
  return { contract: newContract, state: saveContractCenter(centerState) };
}

export function generateSigningUrl(contractId, taskId, personName, actor = '人事 · 周宁') {
  const state = loadContractCenter();
  const url = `https://sign-uat.fadada.com/h5/sign?taskId=${encodeURIComponent(taskId || contractId)}&ts=${Date.now()}`;
  appendAudit(state, actor, 'contract.signing_url', taskId || contractId, `为 ${personName || '员工'} 生成并复制法大大 H5 催签链接`);
  saveContractCenter(state);
  return url;
}

export function getBatchSummaryCounts(batch) {
  const items = batch?.items || [];
  return {
    total: items.length,
    queued: items.filter(i => ['QUEUED', 'RENDERING'].includes(i.item_status)).length,
    dispatched: items.filter(i => i.item_status === 'SENT_TO_FADADA').length,
    signed: items.filter(i => i.item_status === 'SIGNED').length,
    failed: items.filter(i => i.item_status === 'FAILED').length,
    needs_review: items.filter(i => i.item_status === 'NEEDS_REVIEW').length,
    skipped: items.filter(i => i.item_status === 'SKIPPED').length,
  };
}
