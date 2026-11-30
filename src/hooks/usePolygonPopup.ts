'use client';

import { useCallback, useEffect, useRef } from 'react';
import type { RouteRisk } from '@/lib/types';

export interface PolygonPopupData {
  lng: number;
  lat: number;
  risks: RouteRisk[];
  isManual?: boolean;
}

interface UsePolygonPopupProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  AMap: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  map: any;
  ignoredRiskIds: Set<string>;
  onBatchIgnoreRisks: (ids: string[], ignore: boolean) => void;
  onChanged?: () => void;
  showToast?: (msg: string, variant?: 'success' | 'error') => void;
}

export function usePolygonPopup({
  AMap,
  map,
  ignoredRiskIds,
  onBatchIgnoreRisks,
  onChanged,
  showToast,
}: UsePolygonPopupProps) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const infoWindowRef = useRef<any>(null);

  const ignoredRef = useRef(ignoredRiskIds);
  ignoredRef.current = ignoredRiskIds;

  useEffect(() => {
    if (!AMap || !map) return;
    const iw = new AMap.InfoWindow({
      offset: new AMap.Pixel(0, -20),
      zIndex: 3100,
      isCustom: false,
    });
    infoWindowRef.current = iw;
    return () => {
      iw.close();
    };
  }, [AMap, map]);

  const openPolygonPopup = useCallback(
    (data: PolygonPopupData) => {
      if (!AMap || !map || !infoWindowRef.current) return;
      const { lng, lat, risks, isManual } = data;

      if (isManual) {
        showToast?.('此为手动添加的避让区，可在控制面板中点击删除', 'success');
        return;
      }

      if (risks.length === 0) return;

      const riskIds = risks.map((r) => r.id);
      // 若包含的探头全部在 ignored 集合中，则视为已整组取消避让
      let isAllIgnored = riskIds.every((id) => ignoredRef.current.has(id));

      const container = document.createElement('div');
      container.style.cssText =
        'padding:12px;min-width:250px;max-width:320px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#0f172a;';

      // 1. 顶部徽标
      const header = document.createElement('div');
      header.style.cssText = 'display:flex;align-items:center;gap:6px;margin-bottom:6px;';
      header.innerHTML = `
        <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#ef4444;"></span>
        <span style="font-size:11px;font-weight:800;color:#ef4444;">系统避让阻断区域</span>
        <span style="margin-left:auto;font-size:10px;font-weight:700;color:#64748b;background:#f1f5f9;padding:1px 6px;border-radius:4px;">共 ${risks.length} 处监控</span>
      `;
      container.appendChild(header);

      // 2. 标题
      const title = document.createElement('h4');
      title.style.cssText = 'margin:0 0 6px 0;font-size:13px;font-weight:700;line-height:1.4;color:#1e293b;';
      title.textContent = '点击了自动避让多边形框';
      container.appendChild(title);

      // 3. 包含的探头列表摘要（最多列出3处）
      const listContainer = document.createElement('div');
      listContainer.style.cssText =
        'margin-bottom:8px;padding:6px 8px;border-radius:8px;background:#f8fafc;border:1px solid #e2e8f0;font-size:11px;color:#334155;line-height:1.4;';
      
      const displayRisks = risks.slice(0, 3);
      let listHtml = '<div style="font-weight:700;margin-bottom:4px;color:#0f172a;">包含以下被阻断的监控：</div>';
      displayRisks.forEach((r, idx) => {
        listHtml += `<div style="text-overflow:ellipsis;overflow:hidden;white-space:nowrap;">${idx + 1}. ${r.name || '监控点'}</div>`;
      });
      if (risks.length > 3) {
        listHtml += `<div style="color:#64748b;margin-top:2px;">...以及另外 ${risks.length - 3} 处点位</div>`;
      }
      listContainer.innerHTML = listHtml;
      container.appendChild(listContainer);

      // 4. 状态指示条
      const statusBadge = document.createElement('div');
      statusBadge.style.cssText = 'margin-bottom:8px;padding:4px 8px;border-radius:6px;font-size:11px;font-weight:700;';

      // 5. 核心操作大按钮
      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.style.cssText =
        'width:100%;border:none;padding:9px 12px;border-radius:10px;font-size:12px;font-weight:800;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;transition:all 0.2s;';

      const updateStateDisplay = (allIgnored: boolean) => {
        if (allIgnored) {
          statusBadge.style.background = '#f1f5f9';
          statusBadge.style.border = '1px solid #cbd5e1';
          statusBadge.style.color = '#475569';
          statusBadge.innerHTML = '⚪ 当前状态：整组已取消避让 (不设阻断红框)';

          actionBtn.style.background = '#10b981';
          actionBtn.style.color = '#ffffff';
          actionBtn.style.boxShadow = '0 2px 6px rgba(16,185,129,0.3)';
          actionBtn.innerHTML = '✅ 恢复避让此区域 (重新设防)';
        } else {
          statusBadge.style.background = '#fef2f2';
          statusBadge.style.border = '1px solid #fecaca';
          statusBadge.style.color = '#dc2626';
          statusBadge.innerHTML = '🔴 当前状态：已设红框阻断中 (强制绕路)';

          actionBtn.style.background = '#ef4444';
          actionBtn.style.color = '#ffffff';
          actionBtn.style.boxShadow = '0 2px 6px rgba(239,68,68,0.3)';
          actionBtn.innerHTML = `🚫 取消此避让框 (批量忽略全组 ${risks.length} 处)`;
        }
      };

      updateStateDisplay(isAllIgnored);

      actionBtn.onclick = (e) => {
        e.stopPropagation();
        isAllIgnored = !isAllIgnored;
        onBatchIgnoreRisks(riskIds, isAllIgnored);
        updateStateDisplay(isAllIgnored);
        if (isAllIgnored) {
          showToast?.(`已批量取消该区域 ${risks.length} 处避让 (点击底部重新规划即可直行)`, 'success');
        } else {
          showToast?.(`已恢复该区域 ${risks.length} 处避让`, 'success');
        }
        onChanged?.();
      };

      container.appendChild(statusBadge);
      container.appendChild(actionBtn);

      infoWindowRef.current.setContent(container);
      infoWindowRef.current.open(map, [lng, lat]);
    },
    [AMap, map, onBatchIgnoreRisks, onChanged, showToast],
  );

  return { openPolygonPopup };
}
