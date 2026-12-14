import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resetContractCenter,
  loadContractCenter,
  inspectTemplateContent,
  createContractTemplate,
  publishNewTemplateVersion,
  setTemplateStatus,
  upsertDispatchRule,
  toggleDispatchRule,
  matchDispatchRule,
  parseOfferCompensation,
  toChineseCurrencyUpper,
  computeContractDates,
  upsertSigningEntity,
  verifySigningEntity,
  preflightBatchDispatch,
  dispatchContractBatch,
  simulateBatchItemEvent,
  claimExternalFadadaContract,
  renderContractPreviewData,
  SAMPLE_DOCX_PRESETS,
} from './contractCenter.js';
import { loadHr } from './hrWorkspace.js';

test('TC-01: 模板安全体检拦截 {{签署日期}}、SSTI 控制流 {% if %}、未知变量与宏文件', () => {
  const bad = inspectTemplateContent(SAMPLE_DOCX_PRESETS[1]);
  assert.equal(bad.passed, false);
  assert.ok(bad.errors.some(e => e.includes('{{签署日期}}')));
  assert.ok(bad.errors.some(e => e.includes('{% ... %}')));
  assert.ok(bad.errors.some(e => e.includes('{{月新}}')));

  const macro = inspectTemplateContent(SAMPLE_DOCX_PRESETS[3]);
  assert.equal(macro.passed, false);
  assert.ok(macro.errors.some(e => e.includes('vbaProject.bin') || e.includes('.docx')));

  resetContractCenter('2026-12-14');
  assert.throws(() => createContractTemplate({
    code: 'bad_tpl_01',
    name: '异常测试模板',
    contract_type: '劳动合同',
    file_name: SAMPLE_DOCX_PRESETS[1].fileName,
    text_content: SAMPLE_DOCX_PRESETS[1].textContent,
    publish: true,
  }), /禁止发布/);

  const good = inspectTemplateContent(SAMPLE_DOCX_PRESETS[0]);
  assert.equal(good.passed, true);
  assert.equal(good.detectedAnchors.corp_seal, 8);
  assert.equal(good.detectedAnchors.person_sign, 8);
  assert.equal(good.detectedAnchors.corp_date, 8);
  assert.equal(good.detectedAnchors.person_date, 8);
});

test('TC-02: 模板不可变版本冻结，发布 v2 不影响已发合同绑定 v1', () => {
  resetContractCenter('2026-12-14');
  const before = loadContractCenter();
  const tpl = before.templates.find(t => t.id === 'tpl-ft-labor');
  assert.equal(tpl.versions.length, 1);

  const { version: v2 } = publishNewTemplateVersion('tpl-ft-labor', {
    text_content: SAMPLE_DOCX_PRESETS[0].textContent + '\n补充修订条款 v2',
    change_note: '修订第5条保密条款',
    publish_immediately: true,
  });
  assert.equal(v2.version_no, 2);

  const after = loadContractCenter();
  const updatedTpl = after.templates.find(t => t.id === 'tpl-ft-labor');
  assert.equal(updatedTpl.versions.length, 2);
  assert.equal(updatedTpl.current_version_id, v2.id);
  assert.equal(updatedTpl.versions[0].version_no, 1);
  // Existing demo batch item stays bound to v1
  assert.equal(after.batches[0].items[0].template_version_no, 1);
  assert.equal(after.batches[0].items[0].template_version_id, 'tplv-ft-labor-1');
});

test('TC-03: 多维发送规则优先级路由、409 冲突拦截、未命中不静默回退与停用模板拦截', () => {
  resetContractCenter('2026-12-14');
  const state = loadContractCenter();
  const hr = loadHr();

  // Conflict 409 when same scene + same conditions + same priority
  const existing = state.rules.find(r => r.id === 'rule-ob-ft-cq');
  assert.throws(() => upsertDispatchRule({
    ...existing,
    id: '',
    name: '冲突测试规则',
    is_enabled: true,
  }), /409 规则冲突拦截/);

  // Higher priority (smaller number = 5) wins over priority 10
  upsertDispatchRule({
    name: '高优全职专项规则',
    scene: 'ONBOARDING',
    trigger_mode: 'MANUAL_CONFIRM',
    priority: 5,
    is_enabled: true,
    template_id: 'tpl-supp-1p',
    company_ids: ['comp-cq-muchen'],
    employment_types: ['全职'],
    department_ids: ['dept-9'],
    pay_unit: 'MONTHLY',
    salary_min: 8000,
    salary_max: 20000,
  });

  const nextState = loadContractCenter();
  const hit = matchDispatchRule(nextState, 'ONBOARDING', {
    company_id: 'comp-cq-muchen',
    employment_type: '全职',
    department_id: 'dept-9-5', // child of dept-9!
    position_name: '数据标注员',
    pay_unit: 'MONTHLY',
    base_salary: 8500,
  }, hr.departments);
  assert.equal(hit.status, 'MATCHED');
  assert.equal(hit.rule.priority, 5);
  assert.equal(hit.template.id, 'tpl-supp-1p');

  // Unmatched returns UNMATCHED, never silently falls back
  const miss = matchDispatchRule(nextState, 'ONBOARDING', {
    company_id: 'comp-unknown',
    employment_type: '兼职',
    department_id: 'dept-1',
    pay_unit: 'HOURLY',
    base_salary: 50,
  }, hr.departments);
  assert.equal(miss.status, 'UNMATCHED');
  assert.equal(miss.template, null);

  // Disabling a template referenced by enabled rules is blocked
  assert.throws(() => setTemplateStatus('tpl-ft-labor', 'DISABLED'), /启用中的发送规则引用/);
});

test('TC-04: Offer 审批表薪酬同步门槛、P+A+M 合计、财务大写与非数字拦截', () => {
  assert.equal(toChineseCurrencyUpper(6800), '陆仟捌佰元整');
  assert.equal(toChineseCurrencyUpper(6850.5), '陆仟捌佰伍拾元伍角');
  assert.equal(toChineseCurrencyUpper(8500.25), '捌仟伍佰元贰角伍分');

  const ok = parseOfferCompensation({
    approvalStatus: '通过',
    regularP: '7000',
    regularA: '/',
    regularM: '1500',
    probationP: '5600',
    probationA: '/',
    probationM: '1200',
    bonusV: '项目绩效',
  });
  assert.equal(ok.eligible, true);
  assert.equal(ok.valid, true);
  assert.equal(ok.regularTotal, 8500);
  assert.equal(ok.probationTotal, 6800);
  assert.equal(ok.probationTotalUpper, '陆仟捌佰元整');
  assert.equal(ok.regularA, 0);

  const pending = parseOfferCompensation({ approvalStatus: '审批中', regularP: '6000', regularA: '0', regularM: '0' });
  assert.equal(pending.eligible, false);

  const bad = parseOfferCompensation({
    approvalStatus: '通过',
    regularP: '6500',
    regularA: '待定',
    regularM: '500',
    probationP: '5200',
    probationA: '待定',
    probationM: '400',
  });
  assert.equal(bad.valid, false);
  assert.equal(bad.errorCode, 'salary_parse_error');
});

test('TC-05: 合同期限与试用期自动推算、闰年处理与修改年限自动联动重算', () => {
  const threeYr = computeContractDates({ startDate: '2026-12-15', contractYears: 3, probationMonths: 3 });
  assert.equal(threeYr.startCn, '2026年12月15日');
  assert.equal(threeYr.endCn, '2029年12月14日');
  assert.equal(threeYr.probationEndCn, '2027年03月14日');

  const oneYr = computeContractDates({ startDate: '2026-12-15', contractYears: 1, probationMonths: 0 });
  assert.equal(oneYr.endCn, '2027年12月14日');
  assert.equal(oneYr.probationEndCn, '');

  const leap = computeContractDates({ startDate: '2024-02-29', contractYears: 1, probationMonths: 1 });
  assert.equal(leap.endIso, '2025-02-27');
});

test('TC-06 & TC-07 & TC-08: 3入口限制、主体静默签拦截、单页自动跳过骑缝章、补填不回写主库、阶段B超时转needs_review、外部认领三要素', () => {
  resetContractCenter('2026-12-14');
  const hr = loadHr();

  // Forbidden entry (people-master)
  assert.throws(() => preflightBatchDispatch({
    entry_source: 'PEOPLE_MASTER',
    items: [{ person_id: 'hr-8' }],
  }), /不允许的批量发单入口/);

  // C3: Signing entity without silent sign is hard-blocked
  const shCheck = preflightBatchDispatch({
    entry_source: 'CONTRACT_MANAGEMENT',
    items: [{ person_id: 'hr-4' }],
    selection_mode: 'UNIFIED_TEMPLATE',
    template_id: 'tpl-supp-1p',
    hrState: hr,
  });
  assert.equal(shCheck.items[0].ready, false);
  assert.ok(shCheck.items[0].blocking_errors.some(e => e.includes('未启用或未开通法大大企业静默签授权')));

  // TC-07: 1-page template with cross_page_seal enabled auto-skips cross page seal
  const center = loadContractCenter();
  const suppTpl = center.templates.find(t => t.id === 'tpl-supp-1p');
  const preview1p = renderContractPreviewData({ template: suppTpl, version: suppTpl.versions[0], fields: {} });
  assert.equal(preview1p.crossRequested, true);
  assert.equal(preview1p.crossApplied, false);
  assert.ok(preview1p.crossSkipNote.includes('单页 PDF'));

  // TC-06: Batch onboarding preflight with hr-8 (missing id/address), hr-9 (salary parse error), hr-1 (already signed)
  const pre = preflightBatchDispatch({
    entry_source: 'ONBOARDING_LIST',
    items: [
      { person_id: 'hr-8', onboarding_id: 'onboarding-hr-8' },
      { person_id: 'hr-9', onboarding_id: 'onboarding-hr-9' },
      { person_id: 'hr-1', onboarding_id: 'onboarding-hr-1' },
    ],
    selection_mode: 'UNIFIED_TEMPLATE',
    template_id: 'tpl-ft-labor',
    overrides_by_key: {
      'hr-8:onboarding-hr-8': { 身份证号: '500103200001018888', 通讯地址: '重庆市渝北区临时补填地址' },
    },
    hrState: hr,
  });
  assert.equal(pre.ready_count, 1);
  assert.equal(pre.issue_count, 2);

  // Dispatch with skip_blocked=true
  const { batch } = dispatchContractBatch({
    idempotency_key: 'idem-test-001',
    entry_source: 'ONBOARDING_LIST',
    selection_mode: 'UNIFIED_TEMPLATE',
    default_template_id: 'tpl-ft-labor',
    skip_blocked: true,
    items: pre.items,
  });
  assert.equal(batch.items.filter(i => i.item_status === 'SENT_TO_FADADA').length, 1);
  assert.equal(batch.items.filter(i => i.item_status === 'SKIPPED').length, 2);

  // Verify person master record was NOT mutated by overrides (TC-06)
  const hrAfter = loadHr();
  const hr8After = hrAfter.people.find(p => p.id === 'hr-8');
  assert.notEqual(hr8After.address, '重庆市渝北区临时补填地址');

  // Verify idempotency key deduplicates repeated submit
  const repeat = dispatchContractBatch({
    idempotency_key: 'idem-test-001',
    entry_source: 'ONBOARDING_LIST',
    selection_mode: 'UNIFIED_TEMPLATE',
    default_template_id: 'tpl-ft-labor',
    skip_blocked: true,
    items: pre.items,
  });
  assert.equal(repeat.deduplicated, true);

  // TC-08: Stage B timeout turns item to NEEDS_REVIEW without double-dispatch
  const sentItem = batch.items.find(i => i.item_status === 'SENT_TO_FADADA');
  simulateBatchItemEvent(batch.id, sentItem.id, 'stage_b_timeout');
  const afterTimeout = loadContractCenter().batches.find(b => b.id === batch.id).items.find(i => i.id === sentItem.id);
  assert.equal(afterTimeout.item_status, 'NEEDS_REVIEW');

  // Release & complete signing
  simulateBatchItemEvent(batch.id, sentItem.id, 'confirm_release_retry');
  simulateBatchItemEvent(batch.id, sentItem.id, 'employee_signed_complete');
  const afterSign = loadContractCenter().batches.find(b => b.id === batch.id).items.find(i => i.id === sentItem.id);
  assert.equal(afterSign.item_status, 'SIGNED');

  // TC-08: External Fadada claim 3-element verification
  assert.throws(() => claimExternalFadadaContract({
    person_id: 'hr-1',
    sign_task_id: 'FDD-EXT-20261214-02', // company mismatch (CD vs CQ)
    reason: '测试主体不一致',
  }), /企业主体不一致/);

  const claimed = claimExternalFadadaContract({
    person_id: 'hr-3',
    sign_task_id: 'FDD-EXT-20261214-01',
    reason: '法大大历史直签认领归档',
  });
  assert.equal(claimed.contract.renderMode, 'external_claimed');
  assert.equal(claimed.contract.signed, true);

  // Entity verify works
  const { result: shVerify } = verifySigningEntity('entity-sh');
  assert.equal(shVerify.ok, false);
  upsertSigningEntity({
    id: 'entity-sh',
    company_name: '上海沐晨科技分公司',
    fadada_corp_open_id: 'FDD_CORP_SH_REAL_003',
    default_seal_id: 'SEAL_SH_REAL_003',
    silent_sign_enabled: true,
    is_enabled: true,
  });
  const { result: shVerify2 } = verifySigningEntity('entity-sh');
  assert.equal(shVerify2.ok, true);
});
