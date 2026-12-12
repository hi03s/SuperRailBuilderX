import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import javax.script.ScriptEngine;
import javax.script.ScriptEngineManager;

public class RailChangesScopeFixture {
    public static void main(String[] args) throws Exception {
        String source = new String(Files.readAllBytes(Paths.get(args[0])), StandardCharsets.UTF_8);
        ScriptEngine first = new ScriptEngineManager().getEngineByName("nashorn");
        ScriptEngine second = new ScriptEngineManager().getEngineByName("nashorn");
        if (first == null || second == null) throw new AssertionError("Java 8 Nashorn required");
        first.eval(source);
        second.eval(source);
        first.eval("SRBXRailChanges.begin(); SRBXRailChanges.touch({id:'first-engine'});");
        second.eval("SRBXRailChanges.begin(); SRBXRailChanges.touch({id:'second-engine'});");
        if (!Boolean.TRUE.equals(first.eval("SRBXRailChanges.finish().changed[0].id === 'first-engine'")))
            throw new AssertionError("first engine state leaked");
        if (!Boolean.TRUE.equals(second.eval("SRBXRailChanges.finish().changed[0].id === 'second-engine'")))
            throw new AssertionError("second engine state leaked");
        System.out.println("Java 8/Nashorn: compat/global collector sharing and engine isolation passed");
    }
}
