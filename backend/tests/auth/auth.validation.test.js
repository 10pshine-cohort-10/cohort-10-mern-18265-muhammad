// @ts-check
import { expect } from "chai";
import { registerSchema } from "../../src/modules/auth/auth.validation.js";

describe("Auth Validation - registerSchema", () => {

    const validInput = {
        name: "Fazeel",
        email: "fazeel@example.com",
        password: "StrongPass1!"
    };

    it("should reject an email longer than 254 characters", () => {
        const tooLongEmail = `${"a".repeat(243)}@example.com`;
        const result = registerSchema.safeParse({
            ...validInput,
            email: tooLongEmail
        });

        expect(tooLongEmail).to.have.length(255);
        expect(result.success).to.equal(false);

        if (!result.success) {
            expect(result.error.issues.map((issue) => issue.message)).to.include("Email is too long");
        }
    });

    it("should accept an email of exactly 254 characters", () => {
        const maxLengthEmail = `${"a".repeat(242)}@example.com`;
        const result = registerSchema.safeParse({
            ...validInput,
            email: maxLengthEmail
        });

        expect(maxLengthEmail).to.have.length(254);
        expect(result.success).to.equal(true);
    });

});
