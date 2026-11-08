"use client";

import ContentList from "@/components/shared/content/content-list";
import { useContentStore } from "@/hooks/useContentStore";
import { useParamsStore } from "@/hooks/useParamsStore";
import { useEffect, useState } from "react";
import { useShallow } from "zustand/shallow";
import qs from "query-string";
import { getContent } from "@/lib/actions/content.actions";
import EmptyData from "@/components/shared/empty-data";
import AppPagination from "@/components/shared/app-pagination";
import Search from "@/components/shared/search";
import { Content, PagedResult } from "@/types";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { useRef } from "react";



// NEW: in-memory page cache (300s) so revisited pages are instant
const pageCache = new Map<string, { data: PagedResult<Content>; at: number }>();
const CACHE_TTL_MS = 300_000;
const CACHE_KEY = "content-page:";
const FRESH_MS = 60_000;


function readCache(url: string) {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY + url);
    return raw ? (JSON.parse(raw) as { data: PagedResult<Content>; at: number }) : null;
  } catch {
    return null;
  }
}
function writeCache(url: string, data: PagedResult<Content>) {
  try {
    sessionStorage.setItem(CACHE_KEY + url, JSON.stringify({ data, at: Date.now() }));
  } catch {} // storage full or blocked: just skip caching
}


async function fetchPage(url: string): Promise<PagedResult<Content>> {
  const hit = pageCache.get(url);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.data;

  const data = await getContent(url);
  if (data?.results) pageCache.set(url, { data, at: Date.now() }); // never cache error results
  return data;
}

const queryOptions = { skipEmptyString: true, skipNull: true };

export default function ContentPage() {
  const [loading, setLoading] = useState(true);
  const [fetching,setFetching] = useState(false);
  

  const router = useRouter();
  const searchParams = useSearchParams();
  const pageNumber = Number(searchParams.get("page")) || 1;


 const storeParams = useParamsStore(
  useShallow((state) => ({ pageSize: state.pageSize, searchTerm: state.searchTerm }))
);

const prevTerm = useRef(storeParams.searchTerm);

useEffect(() => {
  if (prevTerm.current !== storeParams.searchTerm) {
    prevTerm.current = storeParams.searchTerm;
    router.replace("?page=1", { scroll: false });
  }
}, [storeParams.searchTerm, router]);

const params = useMemo(
  () => ({ pageNumber, ...storeParams }),
  [pageNumber, storeParams]
);

  const data = useContentStore(
    useShallow((state) => ({
      contents: state.contents,
      totalCount: state.totalCount,
      pageCount: state.pageCount,
    }))
  );

  const setData = useContentStore((state) => state.setData);  

  const url = qs.stringifyUrl(
    {
      url: "",
      query: params,
    },queryOptions
  );

  useEffect(() => {
  let cancelled = false;
  const cached = readCache(url);

  if (cached) {
    setData(cached.data);          // show saved page immediately
    setLoading(false);
    if (Date.now() - cached.at < FRESH_MS) return; // fresh enough, skip the network
  }

  setFetching(true);
  getContent(url).then((result) => {
    if (cancelled) return;
    if (result?.results) writeCache(url, result); // never cache errors
    setData(result);
    setLoading(false);
    setFetching(false);
  });

  return () => { cancelled = true; };
}, [url, setData]);


 

function setPageNumber(page: number) {
  router.replace(`?page=${page}`, { scroll: false });
}

  if (loading) return <h3>Loading...</h3>;
  return (
    <>
      <Search />
      {data.contents && data.contents.length > 0 ? (
        <>
          <ContentList contents={data.contents} />
          <AppPagination
            currentPage={params.pageNumber}
            pageCount={data.pageCount}
            pageChanged={setPageNumber}
          />
        </>
      ) : (
        <EmptyData showReset />
      )}
    </>
  );
}
