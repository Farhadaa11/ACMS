package af.gov.acms.mobile.profile

/**
 * Shared citizen-profile contract for the native Kotlin Android client.
 *
 * Mirrors GET/PATCH /api/account (server: lib/validation/profile.ts) so the
 * Kotlin app and the web app submit identical fields. The server remains
 * authoritative: optional extended fields are validated when present, and
 * extended fields omitted from a PATCH keep their stored values.
 *
 * Kept under android-app/kotlin/ because android-app/android/ is generated
 * and gitignored (Expo prebuild); wire this source into the native module
 * when the Kotlin app is generated (decision D-01).
 *
 * Identity-document types include AMAYESH (کارت آمایش) alongside TAZKIRA and
 * PASSPORT. Date of birth may be sent as Gregorian ISO (YYYY-MM-DD) or as a
 * Jalali slash date (YYYY/MM/DD or DD/MM/YYYY); the server normalizes Jalali
 * input to ISO Gregorian. OCR identity comparison happens only at
 * registration time; later applications reuse this stored profile.
 */
data class CitizenProfile(
    val fullName: String,
    val phone: String,
    val fatherName: String,
    val dateOfBirth: String,
    val gender: String,
    val nationality: String,
    val residenceCountry: String,
    val residenceCity: String,
    val address: String,
    val postalCode: String,
    val identityDocumentType: String,
    val identityDocumentNumber: String,
    val grandfatherName: String = "",
    val placeOfBirth: String = "",
    val secondaryPhone: String = "",
    val addressProvince: String = "",
    val addressDistrict: String = "",
    val addressNeighborhood: String = "",
    val addressStreet: String = "",
    val addressAlley: String = "",
    val addressHouseNumber: String = "",
    val deliveryInstructions: String = "",
    val deliveryAddress: String = "",
    val deliveryRecipientName: String = "",
    val deliveryRecipientPhone: String = "",
)

object CitizenProfileContract {
    val identityDocumentTypes = listOf("TAZKIRA", "PASSPORT", "AMAYESH")
    val genders = listOf("MALE", "FEMALE")

    private val phoneRegex = Regex("^\\+?[0-9]{8,15}$")
    private val isoDateRegex = Regex("^\\d{4}-\\d{2}-\\d{2}$")
    private val jalaliSlashRegex = Regex("^\\d{4}/\\d{1,2}/\\d{1,2}$|^\\d{1,2}/\\d{1,2}/\\d{4}$")

    fun normalizePhone(value: String): String = value.filterNot { it in " -()" }

    fun phoneOk(value: String): Boolean = phoneRegex.matches(normalizePhone(value))

    /** True for Gregorian ISO or Jalali slash dates; the server converts Jalali. */
    fun dateOfBirthOk(value: String): Boolean {
        val t = value.trim()
        return isoDateRegex.matches(t) || jalaliSlashRegex.matches(t)
    }

    /** Field-keyed validation mirroring the server rules for extended fields. */
    fun validateExtended(profile: CitizenProfile): Map<String, String> {
        val errors = linkedMapOf<String, String>()
        fun optLen(key: String, value: String, min: Int, max: Int) {
            if (value.isNotBlank() && (value.trim().length < min || value.trim().length > max)) {
                errors[key] = "length"
            }
        }
        optLen("grandfatherName", profile.grandfatherName, 2, 80)
        optLen("placeOfBirth", profile.placeOfBirth, 2, 80)
        if (profile.secondaryPhone.isNotBlank() && !phoneOk(profile.secondaryPhone)) errors["secondaryPhone"] = "phone"
        optLen("addressProvince", profile.addressProvince, 2, 60)
        optLen("addressDistrict", profile.addressDistrict, 2, 60)
        optLen("addressNeighborhood", profile.addressNeighborhood, 2, 80)
        optLen("addressStreet", profile.addressStreet, 2, 80)
        optLen("addressAlley", profile.addressAlley, 1, 80)
        optLen("addressHouseNumber", profile.addressHouseNumber, 1, 30)
        optLen("deliveryInstructions", profile.deliveryInstructions, 5, 300)
        optLen("deliveryAddress", profile.deliveryAddress, 5, 300)
        optLen("deliveryRecipientName", profile.deliveryRecipientName, 3, 120)
        if (profile.deliveryRecipientPhone.isNotBlank() && !phoneOk(profile.deliveryRecipientPhone)) {
            errors["deliveryRecipientPhone"] = "phone"
        }
        if (!dateOfBirthOk(profile.dateOfBirth)) errors["dateOfBirth"] = "date"
        if (profile.identityDocumentType !in identityDocumentTypes) errors["identityDocumentType"] = "type"
        return errors
    }
}
