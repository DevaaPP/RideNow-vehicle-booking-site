"use client";
import { Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { VEHICLE_ART_SRC } from "@/lib/vehiclePhotos";
import { motion, AnimatePresence } from "framer-motion";
import {
  MapPin, Navigation, ShieldCheck,
  Bike, Car, Truck, Loader2, CheckCircle2,
  XCircle, Clock, CreditCard, Banknote,
  ArrowRight, ArrowLeft, RotateCcw, AlertCircle, Wallet,
  Users, UserPlus, Share2, IndianRupee, Package
} from "lucide-react";
import { FlowSteps, bookingSteps } from "@/shared/components/FlowSteps";
import { OptionalDetails } from "@/shared/components/OptionalDetails";
import { useCallback, useRef, useState, useEffect, useMemo } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import { RootState } from "@/redux/store";
import useGetMe from "@/shared/hooks/useGetMe";
import AuthModal from "@/features/auth/components/AuthModal";
import { getSocket, joinBookingRoom, leaveBookingRoom } from "@/lib/socket";
import { checkoutDispatchAttempt, checkoutStatusFromBooking, isCheckoutEventForRide, isTerminalCheckoutStatus, reduceCheckoutStatus, type CheckoutStatus as Status } from "@/lib/checkoutBookingStatus";
import type { IFareBreakdown } from "@/lib/fareEngine";
import type { BookingFareQuote } from "@/lib/farePolicy";
import GroupRideCard from "@/features/booking/components/GroupRideCard";
import DriverSearchRadar from "@/features/booking/components/DriverSearchRadar";
import PaymentMethodSelector from "@/features/booking/components/PaymentMethodSelector";
import DriverPreferenceSelector from "@/features/booking/components/DriverPreferenceSelector";
import NoWomenDriversModal from "@/features/booking/components/NoWomenDriversModal";
import { DriverPreference } from "@/lib/safetyMatching";
import { VEHICLE_OPTIONS } from "@/lib/vehicleConfig";

const VEHICLE_ICONS: Record<string, any> = {
  scooty: Bike,
  bike: Bike,
  auto: Car,
  mini: Car,
  car: Car,
  priority: Car,
  intercity: Car,
  loading: Truck,
  truck: Truck,
};

export default function CheckoutContent() {
  const router = useRouter();
  const { userData } = useSelector((state: RootState) => state.user);
  useGetMe(true);

  const params = useSearchParams();

  // Query parameter fallbacks (backwards-compatible)
  const pickupParam    = params.get("pickup")    || "";
  const dropParam      = params.get("drop")      || "";
  const vehicleParam   = params.get("vehicle")   || "";
  const vehicleIdParam = params.get("vehicleId") || undefined;
  const driverIdParam  = params.get("driverId")  || undefined;
  const pickupLatParam = params.get("pickupLat") ? Number(params.get("pickupLat")) : null;
  const pickupLngParam = params.get("pickupLng") ? Number(params.get("pickupLng")) : null;
  const dropLatParam   = params.get("dropLat") ? Number(params.get("dropLat")) : null;
  const dropLngParam   = params.get("dropLng") ? Number(params.get("dropLng")) : null;
  const isSmartPickupParam = params.get("isSmartPickup") === "true";
  const smartPickupDetailsParam = params.get("smartPickupDetails");
  const stopsParam = params.get("stops");
  const isFamilyRideParam = params.get("isFamilyRide") === "true";
  const familyMemberParam = params.get("familyMember");
  const isScheduledParam = params.get("isScheduled") === "true";
  const scheduledTimeParam = params.get("scheduledTime");

  const [pickup,       setPickup]       = useState(pickupParam || "Pickup Location");
  const [drop,         setDrop]         = useState(dropParam || "Drop Location");
  const [vehicle,      setVehicle]      = useState(vehicleParam || "car");
  const [vehicleId,    setVehicleId]    = useState<string | undefined>(vehicleIdParam);
  const [fare,         setFare]         = useState(0);
  const [driverId,     setDriverId]     = useState<string | undefined>(driverIdParam);
  const [pickupLat,    setPickupLat]    = useState<number | null>(pickupLatParam);
  const [pickupLng,    setPickupLng]    = useState<number | null>(pickupLngParam);
  const [dropLat,      setDropLat]      = useState<number | null>(dropLatParam);
  const [dropLng,      setDropLng]      = useState<number | null>(dropLngParam);
  const [isSmartPickup, setIsSmartPickup] = useState(isSmartPickupParam);
  const [smartPickupDetails, setSmartPickupDetails] = useState<any>(
    smartPickupDetailsParam ? (() => { try { return JSON.parse(smartPickupDetailsParam); } catch { return null; } })() : null
  );
  const [stops, setStops] = useState<Array<{ address: string; lat: number; lng: number; order: number }>>(
    stopsParam ? (() => { try { return JSON.parse(stopsParam); } catch { return []; } })() : []
  );
  const [isFamilyRide, setIsFamilyRide] = useState(isFamilyRideParam);
  const [familyMemberDetails, setFamilyMemberDetails] = useState<any>(
    familyMemberParam ? (() => { try { return JSON.parse(familyMemberParam); } catch { return null; } })() : null
  );
  const [isScheduled, setIsScheduled] = useState(isScheduledParam);
  const [scheduledPickupTime, setScheduledPickupTime] = useState<string | null>(scheduledTimeParam);
  const scheduledPickupDate = scheduledPickupTime ? new Date(scheduledPickupTime) : null;
  const [serviceMode, setServiceMode] = useState<"passenger" | "logistics">("passenger");
  const [cargoDetails, setCargoDetails] = useState<any | null>(null);
  const [pickupDetails, setPickupDetails] = useState<any | null>(null);
  const [dropDetails, setDropDetails] = useState<any | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [paymentUncertain, setPaymentUncertain] = useState(false);
  const [driverPreference, setDriverPreference] = useState<DriverPreference>("any");
  const [noWomenDrivers, setNoWomenDrivers] = useState(false);
  const [searchRadiusKm, setSearchRadiusKm] = useState<number>(10);
  const [showAuthModal, setShowAuthModal] = useState(false);

  const VehicleIcon = VEHICLE_ICONS[vehicle.toLowerCase()] || Car;

  const [loading,       setLoading]       = useState(false);
  const [bookingId,     setBookingId]     = useState<string | null>(null);
  const [status,        setStatus]        = useState<Status>("idle");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "online" | "wallet" | null>(null);
  const [useWallet,     setUseWallet]     = useState<boolean>(false);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [countdown, setCountdown] = useState(45);
  const [dispatchAttempt, setDispatchAttempt] = useState<{ key: string; end: number; serverDeadline?: number } | null>(null);
  const currentBooking = useRef<string | null>(null);
  const currentStatus = useRef<Status>("idle");
  const createPending = useRef(false);
  const cancellationPending = useRef(false);
  const restoreAllowed = useRef(true);
  const requestKey = useRef<{ signature: string; key: string } | null>(null);
  const refreshCheckout = useRef<(() => void) | null>(null);
  const timeoutsSent = useRef(new Set<string>());

  const applyStatus = useCallback((next: Status) => {
    const resolved = reduceCheckoutStatus(currentStatus.current, next);
    currentStatus.current = resolved;
    setStatus(resolved);
  }, []);

  const attachBooking = useCallback((id: string, rawStatus: unknown) => {
    currentBooking.current = id;
    restoreAllowed.current = false;
    setBookingId(id);
    const initial = checkoutStatusFromBooking(rawStatus);
    if (initial) applyStatus(initial);
  }, [applyStatus]);

  function startAnotherBooking() {
    currentBooking.current = null;
    currentStatus.current = "idle";
    restoreAllowed.current = false;
    requestKey.current = null;
    timeoutsSent.current.clear();
    setBookingId(null);
    setStatus("idle");
    setPaymentMethod(null);
    setPaymentUncertain(false);
    setUseWallet(false);
    setBookingBreakdown(null);
    setIsGroupRide(false);
    setGroupInviteCode(null);
    setGroupMembers([]);
    setInviteName("");
    setInviteEmail("");
    setActionError("");
    setDispatchAttempt(null);
    setCountdown(45);
  }
  const [bookingBreakdown, setBookingBreakdown] = useState<IFareBreakdown | null>(null);
  const [distanceKm,    setDistanceKm]    = useState<number | null>(null);

  const [isHydrated, setIsHydrated] = useState(false);
  const [quotedFare, setQuotedFare] = useState<{ routeKey: string; quote: BookingFareQuote } | null>(null);
  const [quoteError, setQuoteError] = useState("");
  const [canQuoteIntercity, setCanQuoteIntercity] = useState(false);
  const [quoteRefresh, setQuoteRefresh] = useState(0);
  const quoteRouteKey = useMemo(() => JSON.stringify({
    vehicle, pickupLat, pickupLng, dropLat, dropLng, stops, serviceMode,
  }), [vehicle, pickupLat, pickupLng, dropLat, dropLng, stops, serviceMode]);

  const activeQuote = quotedFare?.routeKey === quoteRouteKey ? quotedFare.quote : null;
  const computedBreakdown = bookingId ? bookingBreakdown : activeQuote?.breakdown;
  const effectiveFare = computedBreakdown?.totalFare ?? (bookingId ? fare : 0);

  useEffect(() => {
    if (!isHydrated || bookingId || !pickupLat || !pickupLng || !dropLat || !dropLng) return;
    const controller = new AbortController();
    setQuoteError("");
    setCanQuoteIntercity(false);
    fetch("/api/booking/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: quoteRouteKey,
      signal: controller.signal,
      cache: "no-store",
    }).then(async (response) => {
      const data = await response.json();
      if (!response.ok || !data.success || !data.quote) {
        if (!controller.signal.aborted) setCanQuoteIntercity(data.alternateVehicle === "intercity");
        throw new Error(data.message || "We couldn’t calculate your fare.");
      }
      if (!controller.signal.aborted) setQuotedFare({ routeKey: quoteRouteKey, quote: data.quote });
    }).catch((error) => {
      if (!controller.signal.aborted) setQuoteError(error instanceof Error ? error.message : "We couldn’t calculate your fare.");
    });
    return () => controller.abort();
  }, [quoteRouteKey, quoteRefresh, isHydrated, bookingId, pickupLat, pickupLng, dropLat, dropLng]);

  useEffect(() => {
    if (activeQuote && !bookingId) setFare(activeQuote.breakdown.totalFare);
  }, [activeQuote, bookingId]);


  useEffect(() => {
    try {
      if (typeof window !== "undefined") {
        const raw = sessionStorage.getItem("ridenow_booking_draft") || localStorage.getItem("ridenow_booking_draft");
        if (raw) {
          const draft = JSON.parse(raw);
          if (draft.pickup && draft.pickup !== "Pickup Location") setPickup(draft.pickup);
          if (draft.drop && draft.drop !== "Drop Location") setDrop(draft.drop);
          if (draft.vehicle) setVehicle(draft.vehicle);
          if (draft.vehicleId) setVehicleId(draft.vehicleId);
          if (draft.driverId) setDriverId(draft.driverId);
          if (typeof draft.pickupLat === "number") setPickupLat(draft.pickupLat);
          if (typeof draft.pickupLng === "number") setPickupLng(draft.pickupLng);
          if (typeof draft.dropLat === "number") setDropLat(draft.dropLat);
          if (typeof draft.dropLng === "number") setDropLng(draft.dropLng);
          if (typeof draft.distanceKm === "number") setDistanceKm(draft.distanceKm);
          if (draft.isSmartPickup !== undefined) setIsSmartPickup(Boolean(draft.isSmartPickup));
          if (draft.smartPickupDetails) setSmartPickupDetails(draft.smartPickupDetails);
          if (Array.isArray(draft.stops)) setStops(draft.stops);
          if (draft.isFamilyRide !== undefined) setIsFamilyRide(Boolean(draft.isFamilyRide));
          if (draft.familyMemberDetails) setFamilyMemberDetails(draft.familyMemberDetails);
          if (draft.isScheduled !== undefined) setIsScheduled(Boolean(draft.isScheduled));
          if (draft.scheduledTime) setScheduledPickupTime(draft.scheduledTime);
          if (draft.serviceMode) setServiceMode(draft.serviceMode);
          if (draft.cargoDetails) setCargoDetails(draft.cargoDetails);
          if (draft.pickupDetails) setPickupDetails(draft.pickupDetails);
          if (draft.dropDetails) setDropDetails(draft.dropDetails);
          if (draft.driverPreference === "any" || draft.driverPreference === "woman") {
            setDriverPreference(draft.driverPreference);
          }
        }
      }
      if (typeof window !== "undefined" && window.location.search) {
        window.history.replaceState({}, "", "/checkout");
      }
    } catch (err) {
      console.warn("Failed to load booking draft from storage:", err);
    } finally {
      setIsHydrated(true);
    }
  }, []);

  /* Fetch Wallet Balance */
  useEffect(() => {
    const fetchWallet = async () => {
      try {
        const res = await fetch("/api/wallet");
        const data = await res.json();
        if (data.success) {
          setWalletBalance(data.balance ?? 0);
          // If wallet has sufficient balance, default to wallet payment
          if (fare > 0 && data.balance >= fare) {
            setPaymentMethod("wallet");
          }
        }
      } catch (err) {
        console.error("Failed to fetch wallet in checkout:", err);
      }
    };
    fetchWallet();
  }, [fare]);

  /* Group Ride & Split Fare State */
  const [isGroupRide, setIsGroupRide] = useState(false);
  const [groupInviteCode, setGroupInviteCode] = useState<string | null>(null);
  const [groupMembers, setGroupMembers] = useState<any[]>([]);
  const [splitFarePerPerson, setSplitFarePerPerson] = useState<number | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviting, setInviting] = useState(false);
  const [inviteNotice, setInviteNotice] = useState<{ kind: "status" | "alert"; text: string } | null>(null);

  const [groupSetupPending, setGroupSetupPending] = useState(false);
  const createGroupInvite = async (targetId: string) => {
    if (groupSetupPending) return;
    setGroupSetupPending(true);
    setInviteNotice(null);
    try {
      const res = await fetch(`/api/booking/${targetId}/group/invite`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.groupInviteCode) {
        throw new Error(data.message || "Could not create the invite link. Try again.");
      }
      setGroupInviteCode(data.groupInviteCode);
      setGroupMembers(data.booking.groupMembers || []);
      setSplitFarePerPerson(data.splitFarePerPerson);
    } catch (err) {
      setInviteNotice({ kind: "alert", text: err instanceof Error ? err.message : "Could not create the invite link. Try again." });
    } finally {
      setGroupSetupPending(false);
    }
  };

  const handleToggleGroupRide = () => setIsGroupRide(!isGroupRide);

  const handleSendInvite = async () => {
    if (inviting || !bookingId || !inviteEmail.trim() || !inviteName.trim()) return;
    try {
      setInviting(true);
      setInviteNotice(null);
      const res = await fetch(`/api/booking/${bookingId}/group/invite`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteeEmail: inviteEmail.trim(), inviteeName: inviteName.trim() }),
      });
      const data = await res.json();
      if (data.success) {
        setGroupInviteCode(data.groupInviteCode);
        setGroupMembers(data.booking.groupMembers || []);
        setSplitFarePerPerson(data.splitFarePerPerson);
        setInviteEmail("");
        setInviteName("");
        setInviteNotice({ kind: "status", text: "Invite added. Share the link or code with your friend." });
      } else {
        setInviteNotice({ kind: "alert", text: data.message || "Could not add the invite. Check the email address and try again." });
      }
    } catch (err) {
      console.error("Invite send error:", err);
      setInviteNotice({ kind: "alert", text: "Could not add the invite. Check your connection and try again." });
    } finally {
      setInviting(false);
    }
  };

  /* ── CREATE BOOKING ── */
  const handleCreateBooking = async (overrideOptions?: {
    overridePreference?: DriverPreference;
    overrideRadius?: number;
  }) => {
    if (loading || createPending.current || currentBooking.current) return;
    setBookingError(null);

    const activePreference = overrideOptions?.overridePreference || driverPreference;
    const activeRadius = overrideOptions?.overrideRadius || searchRadiusKm;

    if (overrideOptions?.overridePreference) {
      setDriverPreference(overrideOptions.overridePreference);
    }
    if (overrideOptions?.overrideRadius) {
      setSearchRadiusKm(overrideOptions.overrideRadius);
    }

    if (!userData) {
      setBookingError("Please sign in or create an account to request a ride. Your booking draft is saved.");
      setShowAuthModal(true);
      return;
    }

    if (userData && (!userData.mobileNumber || !userData.isMobileVerified)) {
      window.dispatchEvent(new CustomEvent("open-phone-link-modal"));
      return;
    }

    if (!pickupLat || !pickupLng || !dropLat || !dropLng) {
      setBookingError("Missing location coordinates. Please return to the map and select pickup and destination.");
      return;
    }

    if (!activeQuote) return;

    createPending.current = true;
    restoreAllowed.current = false;
    const signature = JSON.stringify([quoteRouteKey, isScheduled, scheduledPickupTime, activePreference, activeRadius, isFamilyRide, familyMemberDetails, cargoDetails, activeQuote.breakdown.totalFare]);
    try {
      if (requestKey.current?.signature !== signature) requestKey.current = { signature, key: window.crypto.randomUUID() };
      setLoading(true);
      const res = await fetch("/api/booking/create", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": requestKey.current.key },
        body: JSON.stringify({
          pickup,
          drop,
          vehicle,
          vehicleId,
          expectedFare: activeQuote.breakdown.totalFare,
          driverId,
          pickupLat,
          pickupLng,
          dropLat,
          dropLng,
          isSmartPickup,
          smartPickupDetails,
          stops,
          isFamilyRide,
          familyMemberDetails,
          isScheduled,
          scheduledPickupTime,
          serviceMode,
          cargoDetails,
          pickupDetails: pickupDetails || (pickupLat && pickupLng ? {
            name: pickup.split(",")[0],
            formattedAddress: pickup,
            coordinates: [pickupLat, pickupLng],
          } : undefined),
          dropDetails: dropDetails || (dropLat && dropLng ? {
            name: drop.split(",")[0],
            formattedAddress: drop,
            coordinates: [dropLat, dropLng],
          } : undefined),
          driverPreference: activePreference,
          searchRadiusKm: activeRadius,
        }),
      });

      const data = await res.json();

      if (res.status === 401) {
        setBookingError("Please sign in to request a ride. Your booking details are preserved.");
        setShowAuthModal(true);
        return;
      }

      if (res.status === 403 && data.requiresPhoneVerification) {
        window.dispatchEvent(new CustomEvent("open-phone-link-modal"));
        return;
      }

      if (res.status === 409 && data.code === "FARE_CHANGED") {
        if (data.quote) setQuotedFare({ routeKey: quoteRouteKey, quote: data.quote });
        else {
          setQuotedFare(null);
          setQuoteRefresh((value) => value + 1);
        }
        setBookingError(data.message || "Your fare changed. Review the updated total before requesting the ride.");
        return;
      }

      if (res.status === 400 && data.isServiceUnavailable) {
        setQuotedFare(null);
        setQuoteError(data.message || "This vehicle is not available for the road distance.");
        setCanQuoteIntercity(data.alternateVehicle === "intercity");
        return;
      }

      if (res.status === 404 && data.noWomenDriversAvailable) {
        setNoWomenDrivers(true);
        setBookingError(null);
        return;
      }

      if (!res.ok || !data.success) {
        setBookingError(data.message || "Failed to create booking. Please try again.");
        return;
      }

      if (typeof data.booking?._id !== "string" || !checkoutStatusFromBooking(data.booking.status)) {
        setBookingError("We couldn’t confirm this booking. Check Your trips before starting another request.");
        return;
      }
      if (!data.alreadyActive) {
        try {
          sessionStorage.removeItem("ridenow_booking_draft");
          localStorage.removeItem("ridenow_booking_draft");
        } catch {}
      }

      attachBooking(data.booking._id, data.booking.status);
      setFare(data.booking.fare);
      if (data.booking.fareBreakdown) setBookingBreakdown(data.booking.fareBreakdown);
      const createdType = data.booking.fareBreakdown?.vehicleType || data.booking.vehicle?.type || vehicle;
      if (createdType) setVehicle(createdType);
      if (data.booking.pickupAddress) setPickup(data.booking.pickupAddress);
      if (data.booking.dropAddress) setDrop(data.booking.dropAddress);

      if (data.booking.status === "scheduled") {
        router.replace(`/ride/${data.booking._id}`);
      }
    } catch (err: any) {
      console.error("Booking creation error:", err);
      setBookingError("We couldn’t confirm the request. Your details are still here. Try again to check the same request.");
    } finally {
      createPending.current = false;
      setLoading(false);
    }
  };

  function verifyTripAfterPayment() {
    setPaymentUncertain(true);
    setActionError("Checking your trip confirmation. Don’t pay again until the status is clear.");
    refreshCheckout.current?.();
  }

  /* ── PAYMENT CONFIRM ── */
  const handlePaymentConfirm = async () => {
    if (!bookingId || loading) return;

    if (paymentUncertain) return;
    let paymentWindowOpen = false;
    setActionError("");
    try {
      setLoading(true);

      const walletToDeduct = useWallet && (walletBalance || 0) > 0 ? Math.min(walletBalance || 0, fare) : 0;
      const remainingFare = Math.max(0, fare - walletToDeduct);

      // If full fare is covered by wallet or wallet payment chosen
      if (remainingFare === 0 || paymentMethod === "wallet") {
        const res = await fetch("/api/wallet/pay", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ bookingId }),
        });

        const data = await res.json();

        if (data.success || data.alreadyConfirmed) {
          verifyTripAfterPayment();
          return;
        } else if (data.insufficientBalance) {
          setActionError("Your wallet balance is too low. Turn off wallet payment and choose Cash or Online.");
          return;
        } else {
          setActionError("Wallet payment could not be confirmed. Check your balance or choose another payment method.");
          return;
        }
      }

      if (paymentMethod === "cash") {
        const res = await fetch(`/api/booking/${bookingId}/confirm-payment`,{
          method:"POST",
          headers:{ "Content-Type":"application/json" },
          body:JSON.stringify({
            method:"cash",
            useWallet: walletToDeduct > 0,
            walletAmount: walletToDeduct,
          })
        });

        const data = await res.json();

        if (data.success || data.alreadyConfirmed) {
          verifyTripAfterPayment();
        } else {
          setActionError("Cash payment could not be confirmed. You can try again.");
        }

        return;
      }

      /* LOAD RAZORPAY SCRIPT */

      const razorpayLoaded = await loadRazorpayScript();

      if (!razorpayLoaded) {
        setActionError("Online payment could not open. Try again or choose Cash.");
        return;
      }

      /* CREATE ORDER */

      const orderRes = await fetch("/api/payment/create",{
        method:"POST",
        headers:{ "Content-Type":"application/json" },
        body:JSON.stringify({ bookingId })
      });

      const orderData = await orderRes.json();

      if (!orderRes.ok || !orderData.orderId) {
        setLoading(false);
        setActionError("Online payment could not start. Try again or choose Cash.");
        return;
      }

      const options = {
        key:
          orderData.keyId ||
          process.env.NEXT_PUBLIC_RAZORPAY_KEY ||
          process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
          "",
        amount: orderData.amount,
        currency: "INR",
        name: "RideNow",
        description: "Ride Payment",
        order_id: orderData.orderId,
        modal: {
          ondismiss: function () {
            setLoading(false);
          },
        },
        handler: async function (response:any) {
          setLoading(true);
          try {
            const verify = await fetch("/api/payment/verify",{
              method:"POST",
              headers:{ "Content-Type":"application/json" },
              body:JSON.stringify({
                bookingId,
                ...response
              })
            });

            const verifyData = await verify.json();

            if (verifyData.success || verifyData.alreadyConfirmed) {
              verifyTripAfterPayment();
              setLoading(false);
            } else {
              setPaymentUncertain(true);
              setActionError("We couldn’t verify the payment. Check your trip before paying again.");
              setLoading(false);
            }
          } catch {
            setPaymentUncertain(true);
            setActionError("We couldn’t verify the payment. Check your trip before paying again.");
            setLoading(false);
          }
        }
      };

      const paymentObject = new (window as any).Razorpay(options);
      paymentObject.open();
      paymentWindowOpen = true;

    }

    catch(err){
      console.error(err);
      setPaymentUncertain(true);
      setActionError("We couldn’t confirm the payment status. Check your trip before paying again.");
    }

    finally{
      if (!paymentWindowOpen) setLoading(false);
    }
  };

  /* ── CANCEL ── */
  const handleCancelBooking = async () => {
    if (!bookingId || cancellationPending.current) return;
    cancellationPending.current = true;
    setActionError("");
    setCancelling(true);
    try {
      const response = await fetch(`/api/booking/${bookingId}/cancel`, { method: "POST" });
      const data = await response.json();
      if (!response.ok || !data.success || (data.alreadyCancelled && data.status !== "cancelled")) {
        setActionError("The trip was not cancelled here. Check the current trip status before trying again.");
        return;
      }
      if (currentBooking.current === bookingId) {
        if (data.settlementConfirmed === false) {
          setActionError("Your trip was cancelled. The fare or refund could not be confirmed. Keep this trip reference and check your wallet.");
        }
        applyStatus("cancelled");
      }
    } catch {
      setActionError("We couldn’t confirm cancellation. Check your trip status before trying again.");
    } finally {
      cancellationPending.current = false;
      setCancelling(false);
    }
  };

  // One bootstrap only. A response from /my-active never takes over a booking
  // already created or restored by this page and never revives a terminal view.
  const userId = userData?._id ? String(userData._id) : "";
  useEffect(() => {
    if (!userId || !restoreAllowed.current || currentBooking.current) return;
    const abort = new AbortController();
    void fetch("/api/booking/my-active", { signal: abort.signal, cache: "no-store" })
      .then(async (response) => response.ok ? (await response.json()).booking : null)
      .then((booking) => {
        if (abort.signal.aborted || !restoreAllowed.current || currentBooking.current || createPending.current) return;
        restoreAllowed.current = false;
        const phase = checkoutStatusFromBooking(booking?.status);
        if ((phase !== "awaiting_payment" && phase !== "confirmed") || typeof booking?._id !== "string") return;
        attachBooking(booking._id, booking.status);
        setFare(booking.fare);
        setPickup(booking.pickupAddress);
        setDrop(booking.dropAddress);
        if (booking.fareBreakdown) setBookingBreakdown(booking.fareBreakdown);
        const resolvedType = booking.fareBreakdown?.vehicleType || booking.vehicle?.type;
        if (resolvedType) setVehicle(resolvedType);
      })
      .catch(() => {});
    return () => abort.abort();
  }, [userId, attachBooking]);

  const watchBooking = bookingId && !isTerminalCheckoutStatus(status);
  useEffect(() => {
    if (!bookingId || !watchBooking) return;
    const id = bookingId;
    const abort = new AbortController();
    let pending = false;
    let repeat = false;
    let lastUpdated = 0;
    let refreshAfter: ReturnType<typeof setTimeout> | undefined;

    async function refresh() {
      if (abort.signal.aborted || currentBooking.current !== id || isTerminalCheckoutStatus(currentStatus.current)) return;
      if (pending) { repeat = true; return; }
      pending = true;
      const request = new AbortController();
      const cancelRequest = () => request.abort();
      abort.signal.addEventListener("abort", cancelRequest, { once: true });
      const deadlineTimer = setTimeout(cancelRequest, 8_000);
      try {
        const response = await fetch(`/api/booking/${encodeURIComponent(id)}/status`, { cache: "no-store", signal: request.signal });
        if (!response.ok || abort.signal.aborted || currentBooking.current !== id) return;
        const data = await response.json();
        if (abort.signal.aborted || currentBooking.current !== id || isTerminalCheckoutStatus(currentStatus.current)) return;
        const stamp = Date.parse(data.updatedAt || "");
        if (Number.isFinite(stamp) && stamp < lastUpdated) return;
        const phase = checkoutStatusFromBooking(data.status);
        if (!phase) return;
        if (isTerminalCheckoutStatus(phase)) {
          setActionError((message) => message.startsWith("Checking your trip confirmation")
            ? "This trip ended before confirmation. Check Your trips before making another payment."
            : message);
        }
        if (Number.isFinite(stamp)) lastUpdated = stamp;
        if (typeof data.fare === "number") setFare(data.fare);
        if (phase === "requested") {
          const deadline = typeof data.dispatchAttemptDeadline === "number" ? data.dispatchAttemptDeadline : NaN;
          const key = checkoutDispatchAttempt(data) + (Number.isFinite(deadline) ? `:${deadline}` : "");
          const serverNow = typeof data.timestamp === "number" && Number.isFinite(data.timestamp) ? data.timestamp : Date.now();
          const delay = Number.isFinite(deadline) ? Math.max(0, deadline - serverNow) + 300 : 45_000;
          setDispatchAttempt((previous) => previous?.key === key ? previous : { key, end: Date.now() + delay, serverDeadline: Number.isFinite(deadline) ? deadline : undefined });
        } else {
          setDispatchAttempt(null);
        }
        applyStatus(phase);
      } catch {
        // Leave the existing state visible and retry the same booking.
      } finally {
        clearTimeout(deadlineTimer);
        abort.signal.removeEventListener("abort", cancelRequest);
        pending = false;
        if (repeat && !abort.signal.aborted) {
          repeat = false;
          refreshAfter = setTimeout(refresh, 150);
        }
      }
    }

    // WebSocket messages are change hints, not authoritative snapshots. The
    // gateway can fan the same event out twice and messages may be delayed.
    const socket = getSocket(userId ? { userId } : undefined);
    const onEvent = (data: unknown) => {
      if (isCheckoutEventForRide(id, data)) void refresh();
    };
    const onConnect = () => void refresh();
    const events = ["booking-updated", "booking-status-update", "auto-rematch-started", "auto-rematch-searching", "auto-rematch-success"];
    for (const event of events) socket.on(event, onEvent);
    socket.on("connect", onConnect);
    joinBookingRoom(id);
    refreshCheckout.current = onConnect;
    void refresh();
    const poll = setInterval(() => { if (!document.hidden) void refresh(); }, 2_000);
    const onVisibility = () => { if (!document.hidden) void refresh(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      abort.abort();
      clearTimeout(refreshAfter);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisibility);
      if (refreshCheckout.current === onConnect) refreshCheckout.current = null;
      socket.off("connect", onConnect);
      for (const event of events) socket.off(event, onEvent);
      leaveBookingRoom(id);
    };
  }, [bookingId, watchBooking, userId, applyStatus]);

  // One escalation request per verified dispatch attempt. Neither a socket
  // replay nor an identical poll restarts the timer or changes terminal state.
  useEffect(() => {
    if (status !== "requested" || !bookingId || !dispatchAttempt) return;
    const key = `${bookingId}:${dispatchAttempt.key}`;
    if (timeoutsSent.current.has(key)) return;
    const { end } = dispatchAttempt;
    const abort = new AbortController();
    let retry: ReturnType<typeof setTimeout> | undefined;
    const stillSearching = () => !abort.signal.aborted && currentBooking.current === bookingId
      && currentStatus.current === "requested" && !cancellationPending.current;

    async function expireAttempt(canRetry: boolean) {
      if (!stillSearching()) return;
      let retryable = false;
      try {
        const response = await fetch(`/api/booking/${encodeURIComponent(bookingId!)}/timeout`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dispatchAttemptDeadline: dispatchAttempt?.serverDeadline }),
          signal: abort.signal,
        });
        const data = await response.json().catch(() => ({}));
        retryable = response.status >= 500 || data.retryable === true;
      } catch {
        retryable = !abort.signal.aborted;
      } finally {
        if (stillSearching()) refreshCheckout.current?.();
      }
      if (canRetry && retryable && stillSearching()) retry = setTimeout(() => void expireAttempt(false), 2_000);
    }

    setCountdown(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    const interval = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setCountdown(remaining);
      if (remaining > 0 || cancellationPending.current) return;
      clearInterval(interval);
      if (!stillSearching() || timeoutsSent.current.has(key)) return;
      timeoutsSent.current.add(key);
      void expireAttempt(true);
    }, 1_000);
    return () => { abort.abort(); clearTimeout(retry); clearInterval(interval); };
  }, [status, bookingId, dispatchAttempt]);

  useEffect(() => {
    if (status === "awaiting_payment") applyStatus("payment");
  }, [status, applyStatus]);

  useEffect(() => {
    if ((status === "confirmed" || status === "completed") && bookingId) {
      router.replace(`/ride/${bookingId}`);
    }
  }, [status, bookingId, router]);

  /* ── label & link ── */
  const opt = vehicle === "intercity" ? VEHICLE_OPTIONS.car : VEHICLE_OPTIONS[vehicle.toLowerCase() as keyof typeof VEHICLE_OPTIONS];
  const vehicleLabel = vehicle === "intercity" ? "Jaatri Intercity" : opt?.label || (vehicle.charAt(0).toUpperCase() + vehicle.slice(1));

  const editBookUrl = "/book?edit=true";

  const handleReturnToBook = (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    if (typeof window !== "undefined" && pickupLat && dropLat && pickup !== "Pickup Location") {
      try {
        const draft = {
          pickup,
          drop,
          vehicle,
          vehicleId,
          fare: effectiveFare,
          fareBreakdown: computedBreakdown || bookingBreakdown,
          pickupLat,
          pickupLng,
          dropLat,
          dropLng,
          distanceKm,
          isScheduled,
          scheduledTime: scheduledPickupTime,
          stops,
          smartPickupDetails: isSmartPickup ? smartPickupDetails : null,
          familyMemberDetails: isFamilyRide ? familyMemberDetails : null,
          pickupDetails,
          dropDetails,
          serviceMode,
          cargoDetails,
        };
        const serialized = JSON.stringify(draft);
        sessionStorage.setItem("ridenow_booking_draft", serialized);
        localStorage.setItem("ridenow_booking_draft", serialized);
      } catch (_) {}
    }
    router.push("/book?edit=true");
  };

  return (
    <main tabIndex={-1} className="min-h-[100dvh] bg-[var(--background)] text-[var(--text-primary)] px-3 sm:px-4 pt-5 pb-[max(28px,env(safe-area-inset-bottom))] sm:py-10">

      <div className="relative max-w-[46rem] mx-auto z-10 space-y-4 sm:space-y-6">

        {/* ── PAGE HEADER & NAVIGATION ── */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[var(--border-default)] pb-4 sm:pb-5"
        >
          <div className="flex items-center gap-2.5">
            <Link
              href={editBookUrl}
              onClick={handleReturnToBook}
              className="min-w-[44px] min-h-[44px] rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-subtle)] hover:bg-white dark:hover:bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--text-primary)] transition shadow-none cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              aria-label="Back to trip planning"
              title="Back to trip planning"
            >
              <ArrowLeft size={16} />
            </Link>
            <div>
              <h1 className="text-[clamp(1.5rem,5vw,2.25rem)] font-semibold tracking-[-0.04em] text-[var(--text-primary)]">
                Review your ride
              </h1>
            </div>
          </div>

        </motion.div>
        <FlowSteps label="Booking progress" steps={bookingSteps} current={status === "confirmed" ? 3 : 2} />

        {/* Missing locations warning banner */}
        {isHydrated && (!pickupLat || !dropLat || pickup === "Pickup Location" || drop === "Drop Location") && (
          <div className="p-3.5 sm:p-4 bg-[var(--surface-subtle)] border border-[var(--border-default)] rounded-[10px] flex items-center justify-between shadow-none gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertCircle size={18} className="text-[var(--accent-vermilion)] flex-shrink-0" />
              <div>
                <p className="text-xs font-bold text-[var(--accent-vermilion)] dark:text-rose-200 uppercase tracking-wide">No active route selected</p>
                <p className="text-[11px] text-[var(--accent-vermilion)]/90 dark:text-rose-300/90 font-medium">Please choose your pickup and drop locations on the map.</p>
              </div>
            </div>
            <Link
              href={editBookUrl}
              onClick={handleReturnToBook}
              className="min-h-[44px] px-3.5 py-2 bg-[var(--brand-primary)] hover:bg-[var(--brand-strong)] text-[var(--on-primary)] text-xs font-bold uppercase tracking-wider rounded-[8px] transition shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2"
            >
              Choose on Map
            </Link>
          </div>
        )}

        {/* ── UNIFIED BOOKING FLOW (ALL IN ONE TYPE) ── */}
        <div className="bg-[var(--surface-raised)] rounded-[14px] border border-[var(--border-default)] overflow-hidden shadow-sm">

          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-default)] p-3.5 sm:gap-4 sm:p-6">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <div className="relative grid h-14 w-14 shrink-0 place-items-center rounded-[10px] bg-[var(--surface-subtle)] sm:h-16 sm:w-20">
                {opt ? (
                  <Image src={VEHICLE_ART_SRC[opt.id]} alt="" fill sizes="(max-width: 639px) 56px, 80px" unoptimized className="object-contain" />
                ) : <VehicleIcon size={24} aria-hidden="true" />}
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold leading-snug tracking-tight sm:text-xl">{vehicleLabel}</h2>
                <p className="mt-0.5 text-xs leading-snug text-[var(--text-secondary)]">
                  {vehicle === "intercity" ? "Outstation car service" : opt?.tagline || "Upfront pricing"}
                </p>
              </div>
            </div>

            <div className="shrink-0 text-right">
              <p className="text-xs font-medium text-[var(--text-secondary)]">Upfront total</p>
              <div className="text-lg font-semibold tabular-nums tracking-tight text-[var(--text-primary)] sm:text-3xl">
                {computedBreakdown || bookingId ? `₹${effectiveFare.toLocaleString("en-IN")}` : "—"}
              </div>
            </div>
          </div>

          <div className="p-4 sm:p-6 space-y-5">
            {/* ══ 2. ROUTE TIMELINE (CLEAN MINIMALIST VERTICAL FLOW) ══ */}
            <div className="bg-[var(--surface-raised)] border border-[var(--border-default)] rounded-[10px] p-3.5 sm:p-4 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between border-b border-[var(--border-default)]/60 pb-2">
                <h3 className="text-sm font-semibold">Your route</h3>
                <Link
                  href={editBookUrl}
                  onClick={handleReturnToBook}
                  className="inline-flex min-h-11 items-center gap-1 rounded-[8px] px-2 text-xs font-semibold underline underline-offset-4"
                >
                  <MapPin size={11} />
                  <span>Edit route</span>
                </Link>
              </div>

              {/* Pickup Point */}
              <div className="flex items-start gap-3">
                <div className="flex flex-col items-center flex-shrink-0 pt-1">
                  <span className="w-2.5 h-2.5 bg-[var(--brand-primary)] rounded-full" />
                  <span className="w-px h-6 bg-[var(--border-default)] my-1" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">Pickup</p>
                  <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] leading-snug break-words">
                    {pickup}
                  </p>
                </div>
              </div>

              {/* Intermediate Stops */}
              {stops && stops.length > 0 && stops.map((stop, idx) => (
                <div key={idx} className="flex items-start gap-3 pl-0.5">
                  <div className="flex flex-col items-center flex-shrink-0 pt-1">
                    <span className="w-2 h-2 border border-[var(--border-interactive)] bg-[var(--surface-subtle)] rounded-full" />
                    <span className="w-px h-6 bg-[var(--border-default)] my-1" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">Stop {idx + 1}</p>
                    <p className="text-xs font-semibold text-[var(--text-primary)] leading-snug break-words">{stop.address}</p>
                  </div>
                </div>
              ))}

              {/* Drop Point */}
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 pt-1">
                  <span className="w-2.5 h-2.5 bg-[var(--accent-vermilion)] rounded-full" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-[var(--accent-vermilion)]">Destination</p>
                  <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] leading-snug break-words">
                    {drop}
                  </p>
                </div>
              </div>

              {/* Distance and Estimated Travel Time Stats */}
              <div className="pt-2 border-t border-[var(--border-default)]/60 flex items-center justify-between text-[11px] font-mono text-[var(--text-secondary)]">
                <span>Distance: <strong className="text-[var(--text-primary)]">{computedBreakdown?.distanceKm ?? "—"} km</strong></span>
                <span>Est. Time: <strong className="text-[var(--text-primary)]">{activeQuote ? `${activeQuote.durationMinutes} min` : computedBreakdown?.timeMinutes ? `${computedBreakdown.timeMinutes} min` : "—"}</strong></span>
              </div>
            </div>

            {/* ══ CONTEXTUAL BADGES ══ */}
            {/* Smart Pickup Zone */}
            {isSmartPickup && smartPickupDetails && (
              <div className="p-3 bg-[var(--surface-subtle)] border border-[var(--border-default)] rounded-[10px] flex items-start gap-3 text-xs">
                <div className="w-7 h-7 bg-[var(--brand-primary)] text-[var(--on-primary)] rounded-[6px] flex items-center justify-center font-bold text-xs flex-shrink-0 mt-0.5">
                  📍
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-black uppercase tracking-wider text-[var(--text-primary)]">
                    Designated Smart Pickup · {smartPickupDetails.walkingTimeText || "Short Walk"}
                  </p>
                  <p className="font-extrabold text-[var(--text-primary)] mt-0.5">{smartPickupDetails.spotName} — {smartPickupDetails.venueName}</p>
                  {smartPickupDetails.instructions && (
                    <p className="text-[11px] text-[var(--text-secondary)] italic mt-1">&quot;{smartPickupDetails.instructions}&quot;</p>
                  )}
                </div>
              </div>
            )}

            {/* Family Ride Badge */}
            {isFamilyRide && familyMemberDetails && (
              <div className="p-3 bg-[var(--surface-subtle)] border border-[var(--border-default)] rounded-[10px] flex items-start gap-3 text-xs">
                <div className="w-7 h-7 bg-[var(--brand-primary)] text-[var(--on-primary)] rounded-[6px] flex items-center justify-center font-bold text-xs flex-shrink-0 mt-0.5">
                  👨‍👩‍👧
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-black uppercase tracking-wider text-[var(--text-primary)]">Family Account Ride</p>
                  <p className="font-extrabold text-[var(--text-primary)] mt-0.5">
                    Booked for: {familyMemberDetails.name} ({familyMemberDetails.relation}) · {familyMemberDetails.phone || ""}
                  </p>
                </div>
              </div>
            )}

            {/* Scheduled Ride Badge */}
            {isScheduled && scheduledPickupDate && (
              <div className="p-3 bg-[var(--surface-subtle)] border border-[var(--border-default)] rounded-[10px] flex items-start gap-3 text-xs">
                <div className="w-7 h-7 bg-[var(--brand-primary)] text-[var(--on-primary)] rounded-[6px] flex items-center justify-center font-bold text-xs flex-shrink-0 mt-0.5">
                  ⏰
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-black uppercase tracking-wider text-[var(--text-primary)]">Scheduled Advance Trip</p>
                  <p className="font-extrabold text-[var(--text-primary)] mt-0.5">
                    Pickup: {scheduledPickupDate.toLocaleDateString("en-US", {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">Driver assigned 15-30 mins prior to pickup time.</p>
                </div>
              </div>
            )}

            {/* Logistics Cargo Details */}
            {serviceMode === "logistics" && cargoDetails && (
              <div className="p-3 bg-[var(--surface-subtle)] border border-[var(--border-default)] rounded-[10px] flex items-start gap-3 text-xs">
                <div className="w-7 h-7 bg-[var(--brand-primary)] text-[var(--on-primary)] rounded-[6px] flex items-center justify-center font-bold text-xs flex-shrink-0 mt-0.5">
                  <Package size={14} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-black uppercase tracking-wider text-[var(--text-primary)]">Goods Transport Details</p>
                  <p className="font-extrabold text-[var(--text-primary)] mt-0.5">
                    {cargoDetails.cargoType || "General Cargo"} {cargoDetails.cargoWeightKg ? `· ~${cargoDetails.cargoWeightKg} kg` : ""}
                  </p>
                  {cargoDetails.receiverContact && (
                    <p className="text-[11px] text-[var(--text-secondary)]">Receiver: {cargoDetails.receiverContact}</p>
                  )}
                </div>
              </div>
            )}

            {/* ══ 3. ITEMIZED FARE RECEIPT ══ */}
            {!bookingId && isHydrated && pickupLat && dropLat && !activeQuote && (
              <div className="rounded-[10px] border border-[var(--border-default)] bg-[var(--surface-subtle)] p-3 text-sm">
                <p role={quoteError ? "alert" : "status"}>{quoteError || "Calculating your fare…"}</p>
                {quoteError && canQuoteIntercity ? (
                  <button type="button" onClick={() => {
                    setQuoteError("");
                    setCanQuoteIntercity(false);
                    setVehicle("intercity");
                  }} className="min-h-11 rounded-[8px] px-2 font-semibold underline underline-offset-4">
                    Get an intercity quote
                  </button>
                ) : quoteError ? (
                  <button type="button" onClick={() => setQuoteRefresh((value) => value + 1)} className="min-h-11 rounded-[8px] px-2 font-semibold underline underline-offset-4">
                    Retry fare quote
                  </button>
                ) : null}
              </div>
            )}
            {computedBreakdown && (
              <OptionalDetails title="Fare breakdown" description={activeQuote?.estimatedRoute && !bookingId ? "Includes estimated route distance" : "See charges and discounts"}>
                <div className="space-y-1.5 text-xs text-[var(--text-secondary)] font-medium pt-2">
                  <div className="flex justify-between">
                    <span>Base Flagdown Fare</span>
                    <span className="font-bold text-[var(--text-primary)]">₹{computedBreakdown.baseFare}</span>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span>Distance Charge ({computedBreakdown.distanceKm} km × ₹{computedBreakdown.pricePerKm}/km)</span>
                    <span className="font-bold text-[var(--text-primary)]">₹{computedBreakdown.distanceFare}</span>
                  </div>
                  {computedBreakdown.surgeAmount !== 0 && (
                    <div className="flex justify-between text-[11px] text-[var(--accent-vermilion)] font-bold">
                      <span>Rate adjustment ({computedBreakdown.surgeMultiplier}×)</span>
                      <span>{computedBreakdown.surgeAmount < 0 ? "−" : "+"}₹{Math.abs(computedBreakdown.surgeAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[11px]">
                    <span>Platform Service Fee</span>
                    <span className="font-bold text-[var(--text-primary)]">₹{computedBreakdown.platformFee}</span>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span>GST{Number.isFinite(computedBreakdown.taxRate) ? ` (${new Intl.NumberFormat("en-IN", { style: "percent", maximumFractionDigits: 2 }).format(computedBreakdown.taxRate)})` : ""}</span>
                    <span className="font-bold text-[var(--text-primary)]">₹{computedBreakdown.taxes}</span>
                  </div>
                  {computedBreakdown.isStudentDiscountApplied && (
                    <div className="flex justify-between text-[11px] text-emerald-700 dark:text-emerald-400 font-extrabold pt-1 border-t border-[var(--border-default)]">
                      <span>Student Pass discount</span>
                      <span>-₹{computedBreakdown.studentDiscount}</span>
                    </div>
                  )}
                  {!!computedBreakdown.referralDiscount && (
                    <div className="flex justify-between text-xs">
                      <span>Referral discount</span>
                      <span>−₹{computedBreakdown.referralDiscount}</span>
                    </div>
                  )}
                  {!!computedBreakdown.promoDiscount && (
                    <div className="flex justify-between text-xs">
                      <span>Promotion</span>
                      <span>−₹{computedBreakdown.promoDiscount}</span>
                    </div>
                  )}
                  {!!computedBreakdown.roundingAdjustment && (
                    <div className="flex justify-between text-xs">
                      <span>Rounding</span>
                      <span>{computedBreakdown.roundingAdjustment < 0 ? "−" : "+"}₹{Math.abs(computedBreakdown.roundingAdjustment)}</span>
                    </div>
                  )}
                  {Boolean(computedBreakdown.cancellationDues) && (
                    <div className="flex justify-between text-[11px] text-[var(--accent-vermilion)] font-bold pt-1 border-t border-[var(--border-default)]">
                      <span>Unsettled Cancellation Dues</span>
                      <span>+₹{computedBreakdown.cancellationDues}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-black text-[var(--text-primary)] pt-2 border-t border-[var(--border-default)]">
                    <span>Final Fare</span>
                    <span className="font-mono text-[var(--text-primary)] dark:text-[#D7AC62]">₹{effectiveFare}</span>
                  </div>
                </div>
              </OptionalDetails>
            )}

            {/* ══ 4. GROUP RIDE & SPLIT FARE ══ */}
            {(activeQuote || bookingId) && <OptionalDetails title="Group ride" description="Invite people and split the fare" initiallyOpen={isGroupRide}><GroupRideCard
              isGroupRide={isGroupRide}
              effectiveFare={effectiveFare}
              fare={fare}
              groupInviteCode={groupInviteCode}
              groupMembers={groupMembers}
              splitFarePerPerson={splitFarePerPerson}
              inviteName={inviteName}
              inviteEmail={inviteEmail}
              inviting={inviting}
              inviteNotice={inviteNotice}
              canCreateInvite={Boolean(bookingId)}
              creatingInvite={groupSetupPending}
              onCreateInvite={() => { if (bookingId) createGroupInvite(bookingId); }}
              onToggle={() => handleToggleGroupRide()}
              onNameChange={setInviteName}
              onEmailChange={setInviteEmail}
              onSendInvite={handleSendInvite}
            /></OptionalDetails>}

            {/* Announce meaningful transitions, not the per-second search timer. */}
            <p role="status" className="sr-only">{
              loading ? "Submitting your ride request." :
              ({
                requested: "Looking for an available driver.",
                auto_rematching: "Looking for a replacement driver. Your request is still active.",
                awaiting_payment: "A driver accepted. Check your payment options.",
                confirmed: "Your ride is confirmed. You can now track the trip.",
                cancelled: "Your booking was cancelled.",
                rejected: "Your booking was declined.",
                expired: "Your ride request timed out.",
              } as Record<string, string>)[status] || ""
            }</p>
            {/* ══ 5. DYNAMIC STATUS & ACTIONS (RADAR, PAYMENT, OR SUBMISSION) ══ */}
            <div className="pt-2">
              {actionError && <div className="mb-4 rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-subtle)] p-3">
                <p role="alert" className="text-sm font-semibold">{actionError}</p>
                {bookingId && <Link href={`/ride/${bookingId}`} className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">Check trip status</Link>}
              </div>}
              <AnimatePresence mode="wait">

                {/* ── IDLE / INITIAL SUBMISSION ── */}
                {status === "idle" && (
                  <motion.div
                    key="idle"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-4"
                  >
                    {/* Error Banner */}
                    {bookingError && (
                      <div className="p-3.5 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-[8px] flex items-start gap-3 text-left">
                        <AlertCircle size={16} className="text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
                        <div className="flex-1">
                          <p role="alert" className="text-xs font-bold text-red-900 dark:text-red-200">{bookingError}</p>
                          {bookingError.toLowerCase().includes("sign in") && (
                            <button
                              type="button"
                              onClick={() => setShowAuthModal(true)}
                              className="mt-2 min-h-11 text-xs font-bold text-[var(--on-primary)] bg-[var(--brand-primary)] hover:bg-[var(--brand-strong)] px-3.5 py-1.5 rounded-[6px] transition cursor-pointer"
                            >
                              Sign In Now
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Driver Preference Selector */}
                    <OptionalDetails title="Driver preference" description="Any available driver unless you choose otherwise" initiallyOpen={driverPreference !== "any"}>
                      <DriverPreferenceSelector
                        value={driverPreference}
                        onChange={(pref) => {
                          setDriverPreference(pref);
                          setSearchRadiusKm(10);
                        }}
                      />
                    </OptionalDetails>

                    {/* Booking Confirmation CTA Button */}
                    <button
                      type="button"
                      onClick={() => handleCreateBooking()}
                      disabled={loading || !activeQuote || !pickupLat || !dropLat}
                      className="flex min-h-12 w-full items-center justify-center gap-2 rounded-[8px] bg-[var(--action-bg)] px-4 py-3 text-sm font-semibold text-[var(--action-fg)] hover:brightness-95 disabled:cursor-not-allowed disabled:bg-[var(--surface-subtle)] disabled:text-[var(--text-secondary)]"
                    >
                      {loading ? (
                        <>
                          <Loader2 size={18} className="animate-spin" />
                          <span>Submitting your request…</span>
                        </>
                      ) : (
                        <>
                          <span>{activeQuote ? `Request ${vehicleLabel} · ₹${effectiveFare.toLocaleString("en-IN")}` : "Waiting for fare quote"}</span>
                          <ArrowRight size={18} />
                        </>
                      )}
                    </button>

                    <p className="text-center text-xs leading-relaxed text-[var(--text-secondary)]">
                      {isScheduled ? "You can check your scheduled trip under Bookings." : "We’ll show your booking status once your request is received."}
                    </p>
                  </motion.div>
                )}

                {/* ── RADAR SEARCH (REQUESTED) ── */}
                {status === "requested" && (
                  <motion.div
                    key="requested"
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.3 }}
                    className="py-6 flex flex-col items-center justify-center"
                  >
                    <DriverSearchRadar
                      countdown={countdown}
                      pickup={pickup}
                      drop={drop}
                      vehicle={vehicle}
                      onCancel={handleCancelBooking}
                      cancelling={cancelling}
                    />
                  </motion.div>
                )}

                {/* ── AUTO REMATCHING ── */}
                {status === "auto_rematching" && (
                  <motion.div
                    key="auto_rematching"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.35 }}
                    className="py-8 flex flex-col items-center justify-center gap-5 text-center"
                  >
                    <div className="relative w-16 h-16 rounded-full bg-[var(--surface-subtle)] border-2 border-[var(--border-default)] flex items-center justify-center">
                      <RotateCcw size={26} className="text-[var(--text-primary)] animate-spin" />
                    </div>
                    <div>
                      <div className="inline-flex items-center gap-1.5 bg-[var(--surface-subtle)] px-3 py-1 rounded-full text-[var(--text-primary)] text-[10px] font-black uppercase tracking-wider mb-2 border border-[var(--border-default)]">
                        Finding a replacement driver
                      </div>
                      <h3 className="text-lg font-black text-[var(--text-primary)] font-heading">Looking for another driver</h3>
                      <p className="text-[var(--text-secondary)] text-xs font-medium max-w-xs mx-auto mt-1">
                        Your request is still active. We’ll show the next update here.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCancelBooking}
                      disabled={cancelling}
                      className="min-h-[44px] flex items-center gap-2 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition border border-[var(--border-default)] px-4 py-2 rounded-[8px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    >
                      <XCircle size={13} />
                      <span>{cancelling ? "Cancelling…" : "Cancel ride"}</span>
                    </button>
                  </motion.div>
                )}

                {/* ── AWAITING PAYMENT / DRIVER ACCEPTED ── */}
                {status === "awaiting_payment" && (
                  <motion.div
                    key="awaiting_payment"
                    initial={{ opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.35 }}
                    className="py-8 flex flex-col items-center justify-center gap-5 text-center"
                  >
                    <div className="w-16 h-16 rounded-[12px] bg-[var(--brand-primary)] text-[var(--on-primary)] flex items-center justify-center">
                      <CheckCircle2 size={32} />
                    </div>
                    <div>
                      <h3 className="text-xl font-black text-[var(--text-primary)] font-heading">Driver Accepted!</h3>
                      <p className="text-[var(--text-secondary)] text-xs font-medium mt-1">
                        A driver accepted. Loading your payment options to confirm the ride…
                      </p>
                    </div>
                    <div className="w-48 h-1.5 bg-[var(--surface-subtle)] rounded-full overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: "100%" }}
                        transition={{ duration: 2 }}
                        className="h-full bg-[var(--brand-primary)]"
                      />
                    </div>
                  </motion.div>
                )}

                {/* ── PAYMENT METHOD SELECTION ── */}
                {status === "payment" && (
                  <motion.div
                    key="payment"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.3 }}
                    className="space-y-4"
                  >
                    <PaymentMethodSelector
                      selectedMethod={paymentMethod}
                      onSelect={(method) => setPaymentMethod(method)}
                      walletBalance={walletBalance}
                      fare={fare}
                      useWallet={useWallet}
                      onToggleWallet={(val) => {
                        setUseWallet(val);
                        if (val && walletBalance !== null && walletBalance >= fare) {
                          setPaymentMethod("wallet");
                        } else if (!val) {
                          setPaymentMethod((method) => method === "wallet" ? null : method);
                        }
                      }}
                    />

                    {(() => {
                      const walletDeduct = useWallet && (walletBalance || 0) > 0 ? Math.min(walletBalance || 0, fare) : 0;
                      const remaining = Math.max(0, fare - walletDeduct);

                      return (
                        <button
                          type="button"
                          disabled={(!paymentMethod && remaining > 0) || loading || paymentUncertain}
                          onClick={handlePaymentConfirm}
                          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-[8px] border border-[var(--border-interactive)] bg-[var(--action-bg)] px-3 py-2 text-sm font-semibold text-[var(--action-fg)] hover:brightness-95 disabled:cursor-not-allowed disabled:border-[var(--border-default)] disabled:bg-[var(--surface-subtle)] disabled:text-[var(--text-secondary)]"
                        >
                          {loading ? (
                            <><Loader2 size={16} className="animate-spin" /><span role="status">Processing…</span></>
                          ) : remaining === 0 || paymentMethod === "wallet" ? (
                            <><Wallet size={15} /><span>Pay ₹{fare} from Jaatri Cash</span></>
                          ) : paymentMethod === "cash" ? (
                            <><Banknote size={15} /><span>{walletDeduct > 0 ? `Pay ₹${walletDeduct} Wallet + ₹${remaining} Cash` : "Confirm Cash Ride"}</span></>
                          ) : paymentMethod === "online" ? (
                            <><span>{walletDeduct > 0 ? `Pay ₹${walletDeduct} Wallet + ₹${remaining} Online` : "Proceed to Online Payment"}</span><ArrowRight size={15} /></>
                          ) : (
                            <span>Select Cash or Online for ₹{remaining}</span>
                          )}
                        </button>
                      );
                    })()}
                  </motion.div>
                )}

                {/* ── CONFIRMED ── */}
                {status === "confirmed" && (
                  <motion.div
                    key="confirmed"
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25 }}
                    className="py-8 flex flex-col items-center justify-center gap-4 text-center"
                  >
                    <div className="w-14 h-14 rounded-[12px] bg-[var(--brand-primary)] text-[var(--on-primary)] flex items-center justify-center">
                      <CheckCircle2 size={30} />
                    </div>
                    <div>
                      <h3 className="text-xl font-black text-[var(--text-primary)] font-heading">Ride Confirmed!</h3>
                      <p className="text-[var(--text-secondary)] text-xs font-medium mt-1 max-w-xs">
                        Your driver is en route to pickup point. Live telemetry active.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => { window.location.href = `/ride/${bookingId}`; }}
                      className="mt-2 flex items-center gap-2 bg-[var(--brand-primary)] hover:bg-[var(--brand-strong)] text-[var(--on-primary)] font-bold text-xs uppercase tracking-wider px-6 py-3.5 rounded-[8px] transition cursor-pointer"
                    >
                      <span>Track Your Ride</span>
                      <ArrowRight size={15} />
                    </button>
                  </motion.div>
                )}

                {/* ── CANCELLED ── */}
                {status === "cancelled" && (
                  <motion.div
                    key="cancelled"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25 }}
                    className="py-8 flex flex-col items-center justify-center gap-4 text-center"
                  >
                    <div className="w-14 h-14 rounded-[12px] bg-[var(--surface-subtle)] border border-[var(--border-default)] flex items-center justify-center text-[var(--text-primary)]">
                      <XCircle size={28} />
                    </div>
                    <div>
                      <h3 className="text-lg font-black text-[var(--text-primary)] font-heading">Booking Cancelled</h3>
                      <p className="text-[var(--text-secondary)] text-xs font-medium mt-1">Your ride request has been cancelled.</p>
                    </div>
                    <button
                      type="button"
                      onClick={startAnotherBooking}
                      className="min-h-[44px] flex items-center justify-center gap-2 bg-[var(--brand-primary)] hover:bg-[var(--brand-strong)] text-[var(--on-primary)] font-bold text-xs uppercase tracking-wider px-5 py-3 rounded-[8px] transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2"
                    >
                      <RotateCcw size={13} />
                      <span>Book Again</span>
                    </button>
                  </motion.div>
                )}

                {/* ── REJECTED ── */}
                {status === "rejected" && (
                  <motion.div
                    key="rejected"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25 }}
                    className="py-8 flex flex-col items-center justify-center gap-4 text-center"
                  >
                    <div className="w-14 h-14 rounded-[12px] bg-[var(--surface-subtle)] border border-[var(--border-default)] flex items-center justify-center text-[var(--accent-vermilion)]">
                      <XCircle size={28} />
                    </div>
                    <div>
                      <h3 className="text-lg font-black text-[var(--text-primary)] font-heading">Request Declined</h3>
                      <p className="text-[var(--text-secondary)] text-xs font-medium mt-1">Nearby driver was unavailable. Try requesting again.</p>
                    </div>
                    <button
                      type="button"
                      onClick={startAnotherBooking}
                      className="min-h-[44px] flex items-center justify-center gap-2 bg-[var(--brand-primary)] hover:bg-[var(--brand-strong)] text-[var(--on-primary)] font-bold text-xs uppercase tracking-wider px-5 py-3 rounded-[8px] transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2"
                    >
                      <RotateCcw size={13} />
                      <span>Try Again</span>
                    </button>
                  </motion.div>
                )}

                {/* ── EXPIRED ── */}
                {status === "expired" && (
                  <motion.div
                    key="expired"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25 }}
                    className="py-8 flex flex-col items-center justify-center gap-4 text-center"
                  >
                    <div className="w-14 h-14 rounded-[12px] bg-[var(--surface-subtle)] border border-[var(--border-default)] flex items-center justify-center text-amber-600 dark:text-amber-400">
                      <AlertCircle size={28} />
                    </div>
                    <div>
                      <h3 className="text-lg font-black text-[var(--text-primary)] font-heading">Request Timed Out</h3>
                      <p className="text-[var(--text-secondary)] text-xs font-medium mt-1">No driver accepted within 2 minutes. Please try again.</p>
                    </div>
                    <button
                      type="button"
                      onClick={startAnotherBooking}
                      className="min-h-[44px] flex items-center justify-center gap-2 bg-[var(--brand-primary)] hover:bg-[var(--brand-strong)] text-[var(--on-primary)] font-bold text-xs uppercase tracking-wider px-5 py-3 rounded-[8px] transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2"
                    >
                      <RotateCcw size={13} />
                      <span>Try Again</span>
                    </button>
                  </motion.div>
                )}

              </AnimatePresence>
            </div>
          </div>

        </div>
      </div>

      {/* Auth Modal for Quick Login on Checkout */}
      <AuthModal open={showAuthModal} onClose={() => setShowAuthModal(false)} />

      {/* Dedicated Woman Driver Availability Modal */}
      <NoWomenDriversModal
        isOpen={noWomenDrivers}
        onClose={() => setNoWomenDrivers(false)}
        onKeepSearching={() => {
          setNoWomenDrivers(false);
          handleCreateBooking({ overridePreference: "woman", overrideRadius: 10 });
        }}
        onSearchWiderArea={() => {
          setNoWomenDrivers(false);
          handleCreateBooking({ overridePreference: "woman", overrideRadius: 25 });
        }}
        onSwitchToAnyDriver={() => {
          setNoWomenDrivers(false);
          setDriverPreference("any");
          handleCreateBooking({ overridePreference: "any", overrideRadius: 10 });
        }}
      />
    </main>
  );
}

/* ── RAZORPAY SCRIPT LOADER ── */
const loadRazorpayScript = () => {
  return new Promise<boolean>((resolve) => {
    if ((window as any).Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
};