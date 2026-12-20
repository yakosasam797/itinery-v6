/**
 * V4 · J public API for the builder shell: Add hotel, contact the hotel, hotel status, and options.
 * Gate every use on `isVariantJ()`. Import from "proposal/v4j".
 *
 * Shell wiring:
 * - `onAddHotel(dayId)` → render `<AddHotelModal proposal dayId selectedOptionId onSave onClose onMatchByRooms />`.
 * - On a stay row → `<StayHotelControls proposal service hotels={useHotelDirectory()} onPatch />`.
 * - Header slot → `<OptionsHeaderControls proposal onChange onAdded />`; selected option → `useSelectedOption(p)`.
 * - Item menus → `optionMenuItems(p, service, { onPatch, onForked, onMerge })`; marker → `<OptionMarker />`.
 */
export { AddHotelModal, useHotelDirectory, type AddHotelModalProps } from "./add-hotel-modal";
export { addJHotel, quoteHotel, roomsDraft, roomsLine, type HotelPick } from "./add-hotel";
export { hotelDirectory, searchHotels, cardHotel, supplierHotels, type JHotel, type HotelContact } from "./hotel-directory";
export { enquiryText, contactLinks, phoneDigits, enquirySubject, type Enquiry } from "./enquiry";
export { HotelContactButton } from "./hotel-contact";
export { HotelStatusButton, JHotelStatusChip } from "./hotel-status-control";
export { jHotelStatuses, jStatusMeta, setJHotelStatus, setJQuotedTotal, removeJHotel, type JHotelRecord, type JHotelStatus } from "./hotel-status";
export { StayHotelControls, jRecordFor, withJStatus, stayEnquiry } from "./stay-hotel-controls";
export { addOption, makeDifferentIn, sameInAllOptions, optionVersions, optionMarker, membershipLabel, renameOption, type NewOption } from "./options";
export { AddOptionModal, ManageOptionsModal, OptionsHeaderControls, OptionMarker, optionMenuItems, useSelectedOption } from "./options-manager";
