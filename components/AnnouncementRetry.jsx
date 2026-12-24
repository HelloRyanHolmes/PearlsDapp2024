"use client"
import { useEffect } from "react"
import { retryAnnouncements } from "../utils/announcementClient"
export default function AnnouncementRetry(){
  useEffect(()=>retryAnnouncements(),[])
  return null
}