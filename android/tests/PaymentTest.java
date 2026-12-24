package in.personalplanner.review;

public class PaymentTest {
    public static void main(String[] args) {
        assert Payment.provider("com.phonepe.app").equals("PhonePe");
        assert Payment.provider("com.google.android.apps.nbu.paisa.user").equals("Google Pay");
        assert Payment.provider("com.android.messaging") == null;
        Payment lunch = Payment.parse("You paid ₹1,250.50 to Swiggy");
        assert !lunch.incoming && lunch.paise == 125050 && lunch.name.equals("Swiggy");
        assert Payment.parse("Received Rs. 200 from Asha").incoming;
        assert Payment.parse("Arun sent you ₹500").incoming;
        assert Payment.parse("Payment successful INR 1,00,000").paise == 10000000;
        for (String s : new String[]{"OTP 123456 sent for ₹20","You paid ₹90.999",
                "Payment failed ₹25", "Paid ₹50 cashback ₹10", "Paid ₹100 pending",
                "Refund received ₹75","Paid ₹0","Sent ₹90 to abc@upi, UPI PIN",
                "Request received ₹500","You paid ₹40 and received ₹30","₹120","Paid ₹12,34"})
            assert Payment.parse(s) == null : s;
        System.out.println("Payment parser checks passed");
    }
}
