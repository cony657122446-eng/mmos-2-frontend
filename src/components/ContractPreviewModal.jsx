import React from 'react';
import { Alert, Button, Descriptions, Modal, Space, Tag } from 'antd';
import { PrinterOutlined } from '@ant-design/icons';
import './contract-center.css';

export default function ContractPreviewModal({ open, preview, onClose }) {
  if (!preview) return null;

  const printPreview = () => {
    const win = window.open('', '_blank', 'width=900,height=720');
    if (!win) return;
    const escaped = String(preview.renderedText || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${preview.title} v${preview.versionNo}</title><style>body{font-family:"Songti SC","SimSun",serif;padding:36px 48px;line-height:1.9;color:#111}h1{text-align:center;font-size:20px;border-bottom:1px solid #ccc;padding-bottom:10px}pre{white-space:pre-wrap;font-family:inherit;font-size:14px}.meta{font-family:sans-serif;font-size:12px;color:#555;margin-bottom:16px}</style></head><body><h1>${preview.title}（v${preview.versionNo}）</h1><div class="meta">主体：${preview.entityName} ｜ 预计页数：${preview.pageCount} 页 ｜ 骑缝章：${preview.crossSkipNote}</div><pre>${escaped}</pre></body></html>`);
    win.document.close();
    win.focus();
    win.print();
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      width={920}
      destroyOnHidden
      title={
        <Space wrap>
          <span>模拟 PDF 预览 · {preview.title}</span>
          <Tag color="blue">v{preview.versionNo}</Tag>
          <Tag>{preview.pageCount} 页</Tag>
          {preview.crossApplied
            ? <Tag color="red">已启用企业骑缝章</Tag>
            : preview.crossRequested
              ? <Tag color="orange">单页自动跳过骑缝章</Tag>
              : <Tag>未开启骑缝章</Tag>}
        </Space>
      }
      footer={
        <Space>
          <Button icon={<PrinterOutlined />} onClick={printPreview}>打印 / 另存 PDF</Button>
          <Button type="primary" onClick={onClose}>关闭预览</Button>
        </Space>
      }
    >
      <Descriptions size="small" bordered column={2} style={{ marginBottom: 12 }} items={[
        { key: 'entity', label: '签署主体', children: `${preview.entityName}（公章 ${preview.sealId}）` },
        { key: 'order', label: '签署顺序与静默签', children: preview.signingOrderText },
        { key: 'cross', label: '骑缝章策略', children: preview.crossSkipNote },
        { key: 'anchors', label: '锚点命中数', children: `公章 ${preview.anchors?.corp_seal ?? 0} ｜ 签字 ${preview.anchors?.person_sign ?? 0} ｜ 甲方日期 ${preview.anchors?.corp_date ?? 0} ｜ 乙方日期 ${preview.anchors?.person_date ?? 0}` },
      ]} />

      {preview.crossRequested && !preview.crossApplied && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          title="单页 PDF 自动跳过骑缝章"
          description={preview.crossSkipNote}
        />
      )}

      <div className="cc-pdf-sheet">
        {preview.crossApplied && (
          <div className="cc-pdf-cross-seal" title={`骑缝章 ID：${preview.crossSealId}`}>
            企业骑缝章
          </div>
        )}
        <div className="cc-pdf-sheet-title">{preview.title}</div>
        <div className="cc-pdf-body">{preview.renderedText}</div>

        <div className="cc-anchor-box">
          <div className="cc-anchor-card emp">
            <strong>orderNo=1 · 乙方（员工短信实名签）</strong>
            <div>签字控件 <code>person_sign</code>：锚点「乙方（签字）：」偏移 (+90, 0)</div>
            <div>自动日期 <code>date_sign</code>：锚点「乙方签署日期：」偏移 (+95, 0)（员工落笔当天自动生成）</div>
          </div>
          <div className="cc-anchor-card corp">
            <strong>orderNo=2 · 甲方（企业自动静默盖章 · autoFinish=true）</strong>
            <div>公章控件 <code>corp_seal</code>：锚点「甲方（公章）：」偏移 (+90, 0) · 印章 {preview.sealId}</div>
            <div>自动日期 <code>date_sign</code>：锚点「甲方签署日期：」偏移 (+95, 0)（静默盖章当天自动生成）</div>
            {preview.crossApplied && <div>骑缝章 <code>corp_seal_cross_page</code>：印章 {preview.crossSealId}（右侧居中覆盖全 {preview.pageCount} 页）</div>}
          </div>
        </div>
      </div>
    </Modal>
  );
}
