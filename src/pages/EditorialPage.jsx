import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';
import { getCmsEditorialPage, getCmsPage } from '../api';
import Seo from '../components/Seo';
import { CmsPageUnavailableState } from '../components/cms/CmsManagedPage';
import CmsPageRenderer from '../components/cms/CmsPageRenderer';
import { encodeEditorialPath, resolveEditorialPath } from '../ssr/routeConfig';
import { useSsrData } from '../ssr/SsrDataContext';
import NotFound from './NotFound';

const subscribe = () => () => {};
const getClientSnapshot = () => false;
const getServerSnapshot = () => true;

function EditorialContent({ path, cmsSlug }) {
  const { routeData } = useSsrData();
  const useInitialSeed = useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
  const [result, setResult] = useState(() =>
    useInitialSeed && routeData?.kind === 'editorial-page' && routeData.path === path
      ? routeData
      : null
  );

  useEffect(() => {
    if (result) return undefined;
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const request = cmsSlug ? getCmsPage(cmsSlug, options) : getCmsEditorialPage(path, options);
    request.then(
      (page) => {
        if (!controller.signal.aborted) setResult({ statusCode: 200, page });
      },
      (error) => {
        if (!controller.signal.aborted) setResult({ statusCode: error?.status === 404 ? 404 : 503 });
      }
    );
    return () => controller.abort();
  }, [cmsSlug, path, result]);

  if (!result) {
    return <p className="page-shell page-section text-center text-sm text-muted" role="status">Загружаем контент…</p>;
  }
  if (result.statusCode === 404) return <NotFound />;
  const canonicalPath = encodeEditorialPath(path);
  if (!result.page) {
    return (
      <>
        <Seo title="Страница временно недоступна" canonicalPath={canonicalPath} robots="noindex,nofollow" />
        <CmsPageUnavailableState />
      </>
    );
  }
  return <CmsPageRenderer page={{ ...result.page, path: canonicalPath }} />;
}

export default function EditorialPage({ canonicalPath, cmsSlug } = {}) {
  const { pathname } = useLocation();
  const path = canonicalPath || resolveEditorialPath(pathname);
  return path ? <EditorialContent key={path} path={path} cmsSlug={cmsSlug} /> : <NotFound />;
}
