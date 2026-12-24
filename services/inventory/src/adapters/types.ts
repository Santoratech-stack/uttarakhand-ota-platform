export interface FlightOffer {
  id: string;
  provider: string;
  airline: string;
  airlineCode: string;
  flightNumber: string;
  from: string;
  to: string;
  departureTime: string;
  arrivalTime: string;
  duration: string;
  stops: number;
  cabin: string;
  tripType: 'one-way' | 'round-trip';
  baseFareInr: number;
  taxesInr: number;
  totalInr: number;
  seatsLeft: number;
}

export interface HotelOffer {
  id: string;
  provider: string;
  name: string;
  city: string;
  starRating: number;
  tierLabel: '3-Star' | '4-Star' | 'Luxury';
  roomType: string;
  nights: number;
  rooms: number;
  nightlyRateInr: number;
  gstRatePct: number;
  totalNightlyInr: number;
  stayTotalInr: number;
  amenities: string[];
  image: string;
  rating: number;
}

export interface CabOffer {
  id: string;
  provider: string;
  vehicle: string;
  category: string;
  route: string;
  tripType: 'one-way' | 'round-trip';
  pickupTime: string;
  seats: number;
  luggage: number;
  baseFareInr: number;
  gstInr: number;
  totalInr: number;
  snowChainsIncluded: boolean;
  driverIncluded: boolean;
}

export interface FlightSearchParams {
  from: string;
  to: string;
  date: string;
  returnDate?: string;
  tripType?: 'one-way' | 'round-trip';
  cabin?: 'Economy' | 'Premium Economy' | 'Business';
  adults?: number;
  children?: number;
  infants?: number;
  pax?: number;
}

export interface HotelSearchParams {
  city: string;
  checkIn: string;
  checkOut?: string;
  nights: number;
  rooms?: number;
  adults?: number;
  children?: number;
  guests: number;
  tier?: string;
}

export interface CabSearchParams {
  from: string;
  to: string;
  date: string;
  returnDate?: string;
  tripType?: 'one-way' | 'round-trip';
  pickupTime?: string;
  pax: number;
}

export interface InventoryAdapter {
  readonly name: string;
  searchFlights(params: FlightSearchParams): Promise<FlightOffer[]>;
  searchHotels(params: HotelSearchParams): Promise<HotelOffer[]>;
  searchCabs(params: CabSearchParams): Promise<CabOffer[]>;
}
